import { Router, Request, Response } from 'express';
import { ProductStatus, UserRole } from '@shopsphere/shared';
import slugify from 'slugify';
import mongoose from 'mongoose';
import { asyncHandler } from '../utils/asyncHandler';
import { buildPagination, parsePaginationQuery, sendSuccess } from '../utils/apiResponse';
import { AppError } from '../utils/AppError';
import { escapeRegex } from '../utils/csv';
import { authenticate, optionalAuthenticate } from '../middleware/auth';
import { authorize, requireApprovedSeller } from '../middleware/rbac';
import { validate } from '../middleware/validate';
import { createProductSchema, updateProductSchema } from '../validators/domain.validators';
import { Banner, Brand, Category, PlatformSettings, Product, ProductVariant, User } from '../models';
import { cacheGet, CACHE_KEYS, cacheSet, invalidateCatalogCaches } from '../services/cache.service';

const router = Router();

/**
 * @openapi
 * /products/homepage:
 *   get:
 *     tags: [Products]
 *     summary: Fetch aggregated homepage data (cached in Redis)
 */
router.get(
  '/homepage',
  asyncHandler(async (_req: Request, res: Response) => {
    const cached = await cacheGet<Record<string, unknown>>(CACHE_KEYS.HOMEPAGE);
    if (cached) {
      return sendSuccess(res, cached, 'Homepage data retrieved (cached)');
    }

    const baseFilter = { status: ProductStatus.PUBLISHED, deletedAt: { $exists: false } };
    const productSelect =
      'name slug brandName originalPrice sellingPrice discountPercentage stock images ratingAverage ratingCount isFlashSale flashSaleEndsAt isFeatured isNewArrival isTrending salesCount categoryId';

    const [
      banners,
      categories,
      brands,
      trendingProducts,
      flashSaleProducts,
      bestSellers,
      newArrivals,
      recommendedProducts,
      settings,
    ] = await Promise.all([
      Banner.find({ isActive: true, placement: 'hero' }).sort({ displayOrder: 1 }).lean(),
      Category.find({ isActive: true, isFeatured: true, parentCategory: null })
        .sort({ displayOrder: 1 })
        .limit(12)
        .lean(),
      Brand.find({ isActive: true, isFeatured: true }).sort({ name: 1 }).limit(12).lean(),
      Product.find({ ...baseFilter, isTrending: true }).select(productSelect).sort({ viewCount: -1 }).limit(8).lean(),
      Product.find({ ...baseFilter, isFlashSale: true }).select(productSelect).sort({ discountPercentage: -1 }).limit(8).lean(),
      Product.find(baseFilter).select(productSelect).sort({ salesCount: -1 }).limit(8).lean(),
      Product.find(baseFilter).select(productSelect).sort({ createdAt: -1 }).limit(8).lean(),
      Product.find({ ...baseFilter, isFeatured: true }).select(productSelect).sort({ ratingAverage: -1 }).limit(8).lean(),
      PlatformSettings.findOne({ key: 'global' }).lean(),
    ]);

    const payload = {
      announcement: settings?.announcementActive ? settings.announcementText : null,
      banners,
      categories,
      brands,
      trendingProducts,
      flashSaleProducts,
      bestSellers,
      newArrivals,
      recommendedProducts,
    };

    await cacheSet(CACHE_KEYS.HOMEPAGE, payload, 120);
    sendSuccess(res, payload, 'Homepage data retrieved');
  })
);

/**
 * @openapi
 * /products/suggest:
 *   get:
 *     tags: [Products]
 *     summary: Autocomplete product search suggestions
 */
router.get(
  '/suggest',
  asyncHandler(async (req: Request, res: Response) => {
    const q = String(req.query.q ?? '').trim();
    if (q.length < 2) {
      return sendSuccess(res, { products: [], categories: [], brands: [] }, 'Suggestions');
    }

    const cacheKey = `${CACHE_KEYS.SUGGEST_PREFIX}${q.toLowerCase()}`;
    const cached = await cacheGet(cacheKey);
    if (cached) return sendSuccess(res, cached, 'Suggestions (cached)');

    const regex = new RegExp(escapeRegex(q), 'i');
    const [products, categories, brands] = await Promise.all([
      Product.find({
        status: ProductStatus.PUBLISHED,
        deletedAt: { $exists: false },
        $or: [{ name: regex }, { brandName: regex }, { tags: regex }],
      })
        .select('name slug sellingPrice images brandName')
        .sort({ salesCount: -1 })
        .limit(6)
        .lean(),
      Category.find({ isActive: true, name: regex }).select('name slug').limit(4).lean(),
      Brand.find({ isActive: true, name: regex }).select('name slug').limit(4).lean(),
    ]);

    const result = { products, categories, brands };
    await cacheSet(cacheKey, result, 60);
    sendSuccess(res, result, 'Suggestions');
  })
);

/**
 * @openapi
 * /products:
 *   get:
 *     tags: [Products]
 *     summary: List and filter products with server-side pagination
 */
router.get(
  '/',
  optionalAuthenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit, skip } = parsePaginationQuery(req.query as Record<string, unknown>, 12, 48);
    const cacheKey = `${CACHE_KEYS.PRODUCT_LIST_PREFIX}${JSON.stringify(req.query)}`;

    // Don't cache user-specific recent search updates; cache public catalog responses
    const q = String(req.query.q ?? '').trim();
    if (q && req.user) {
      void User.findByIdAndUpdate(req.user.id, {
        $push: { recentSearches: { $each: [q], $position: 0, $slice: 8 } },
      }).catch(() => {});
    }

    const cached = await cacheGet<{ items: unknown[]; meta: ReturnType<typeof buildPagination>; facets: unknown }>(cacheKey);
    if (cached) {
      return sendSuccess(res, { items: cached.items, facets: cached.facets }, 'Products retrieved (cached)', 200, cached.meta);
    }

    const filter: Record<string, unknown> = {
      status: ProductStatus.PUBLISHED,
      deletedAt: { $exists: false },
    };

    if (q) {
      const regex = new RegExp(escapeRegex(q), 'i');
      filter.$or = [{ name: regex }, { shortDescription: regex }, { brandName: regex }, { tags: regex }];
    }

    if (req.query.category) {
      const catParam = String(req.query.category);
      if (mongoose.isValidObjectId(catParam)) {
        filter.categoryId = new mongoose.Types.ObjectId(catParam);
      } else {
        const cat = await Category.findOne({ slug: catParam }).select('_id').lean();
        if (cat) filter.categoryId = cat._id;
        else return sendSuccess(res, { items: [], facets: { brands: [] } }, 'No products found', 200, buildPagination(page, limit, 0));
      }
    }

    if (req.query.brand) {
      const brandsList = String(req.query.brand)
        .split(',')
        .map((b) => b.trim())
        .filter(Boolean);
      if (brandsList.length > 0) {
        filter.brandName = { $in: brandsList.map((b) => new RegExp(`^${escapeRegex(b)}$`, 'i')) };
      }
    }

    const minPrice = Number(req.query.minPrice);
    const maxPrice = Number(req.query.maxPrice);
    if (!Number.isNaN(minPrice) && minPrice >= 0 || !Number.isNaN(maxPrice) && maxPrice > 0) {
      const priceFilter: Record<string, number> = {};
      if (!Number.isNaN(minPrice) && minPrice >= 0) priceFilter.$gte = minPrice;
      if (!Number.isNaN(maxPrice) && maxPrice > 0) priceFilter.$lte = maxPrice;
      filter.sellingPrice = priceFilter;
    }

    if (req.query.minRating) {
      const minRating = Number(req.query.minRating);
      if (!Number.isNaN(minRating) && minRating > 0) {
        filter.ratingAverage = { $gte: minRating };
      }
    }

    if (req.query.minDiscount) {
      const minDiscount = Number(req.query.minDiscount);
      if (!Number.isNaN(minDiscount) && minDiscount > 0) {
        filter.discountPercentage = { $gte: minDiscount };
      }
    }

    if (req.query.inStock === 'true') {
      filter.stock = { $gt: 0 };
    }

    if (req.query.flashSale === 'true') {
      filter.isFlashSale = true;
    }
    if (req.query.featured === 'true') {
      filter.isFeatured = true;
    }
    if (req.query.trending === 'true') {
      filter.isTrending = true;
    }

    let sortSpec: Record<string, 1 | -1> = { salesCount: -1, createdAt: -1 };
    switch (req.query.sort) {
      case 'price_asc':
        sortSpec = { sellingPrice: 1 };
        break;
      case 'price_desc':
        sortSpec = { sellingPrice: -1 };
        break;
      case 'rating':
        sortSpec = { ratingAverage: -1, ratingCount: -1 };
        break;
      case 'newest':
        sortSpec = { createdAt: -1 };
        break;
      case 'discount':
        sortSpec = { discountPercentage: -1 };
        break;
      default:
        sortSpec = { salesCount: -1, createdAt: -1 };
    }

    const [items, total, brandFacets] = await Promise.all([
      Product.find(filter)
        .populate('categoryId', 'name slug')
        .populate('sellerId', 'storeName storeSlug ratingAverage')
        .sort(sortSpec)
        .skip(skip)
        .limit(limit)
        .lean(),
      Product.countDocuments(filter),
      Product.distinct('brandName', { status: ProductStatus.PUBLISHED, deletedAt: { $exists: false } }),
    ]);

    const meta = buildPagination(page, limit, total);
    const facets = { brands: brandFacets.sort() };
    await cacheSet(cacheKey, { items, meta, facets }, 60);

    sendSuccess(res, { items, facets }, 'Products retrieved', 200, meta);
  })
);

/**
 * @openapi
 * /products/{slug}:
 *   get:
 *     tags: [Products]
 *     summary: Get full product details by slug or ID
 */
router.get(
  '/:slug',
  optionalAuthenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const param = String(req.params.slug);
    const isId = mongoose.isValidObjectId(param);
    const query = isId
      ? { _id: param, deletedAt: { $exists: false } }
      : { slug: param.toLowerCase(), deletedAt: { $exists: false } };

    const product = await Product.findOne(query)
      .populate('categoryId', 'name slug')
      .populate('brandId', 'name slug logoUrl')
      .populate('sellerId', 'storeName storeSlug logoUrl ratingAverage ratingCount businessAddress')
      .lean();

    if (!product) throw AppError.notFound('Product not found.');

    // Public users can only see published products
    const isOwner = req.user?.sellerId && product.sellerId && (product.sellerId as { _id?: mongoose.Types.ObjectId })._id?.toString() === req.user.sellerId;
    if (product.status !== ProductStatus.PUBLISHED && req.user?.role !== UserRole.ADMIN && !isOwner) {
      throw AppError.notFound('Product not found.');
    }

    const [variants, related] = await Promise.all([
      ProductVariant.find({ productId: product._id, isActive: true }).lean(),
      Product.find({
        _id: { $ne: product._id },
        categoryId: (product.categoryId as { _id?: mongoose.Types.ObjectId })?._id || product.categoryId,
        status: ProductStatus.PUBLISHED,
        deletedAt: { $exists: false },
      })
        .select('name slug brandName originalPrice sellingPrice discountPercentage stock images ratingAverage ratingCount')
        .limit(6)
        .lean(),
    ]);

    // Track view count & recently viewed asynchronously
    void Product.findByIdAndUpdate(product._id, { $inc: { viewCount: 1 } }).catch(() => {});
    if (req.user) {
      void User.findByIdAndUpdate(req.user.id, {
        $pull: { recentlyViewedProductIds: product._id },
      })
        .then(() =>
          User.findByIdAndUpdate(req.user!.id, {
            $push: { recentlyViewedProductIds: { $each: [product._id], $position: 0, $slice: 10 } },
          })
        )
        .catch(() => {});
    }

    sendSuccess(res, { product, variants, related }, 'Product retrieved');
  })
);

/**
 * @openapi
 * /products:
 *   post:
 *     tags: [Products]
 *     summary: Create a new product (approved seller or admin)
 */
router.post(
  '/',
  authenticate,
  authorize(UserRole.SELLER, UserRole.ADMIN),
  validate(createProductSchema),
  asyncHandler(async (req: Request, res: Response) => {
    let sellerId = req.user!.sellerId;
    if (req.user!.role === UserRole.SELLER) {
      // Re-verify approved status
      await new Promise<void>((resolve, reject) => {
        requireApprovedSeller(req, res, (err?: unknown) => (err ? reject(err) : resolve()));
      });
      sellerId = req.user!.sellerId;
    } else if (req.body.sellerId) {
      sellerId = req.body.sellerId;
    }

    if (!sellerId) {
      throw AppError.badRequest('A seller account is required to create products.');
    }

    const baseSlug = slugify(req.body.name, { lower: true, strict: true }) || 'product';
    const existingSlug = await Product.findOne({ slug: baseSlug }).lean();
    const slug = existingSlug ? `${baseSlug}-${Math.random().toString(36).slice(2, 7)}` : baseSlug;

    const settings = await PlatformSettings.findOne({ key: 'global' }).lean();
    const requireApproval = settings?.requireProductApproval ?? true;

    const status =
      req.user!.role === UserRole.ADMIN
        ? req.body.status || ProductStatus.PUBLISHED
        : req.body.status === ProductStatus.DRAFT
          ? ProductStatus.DRAFT
          : requireApproval
            ? ProductStatus.PENDING_APPROVAL
            : ProductStatus.PUBLISHED;

    const product = await Product.create({
      ...req.body,
      slug,
      sellerId,
      status,
      hasVariants: Array.isArray(req.body.variants) && req.body.variants.length > 0,
      isFeatured: req.user!.role === UserRole.ADMIN ? Boolean(req.body.isFeatured) : false,
    });

    if (Array.isArray(req.body.variants) && req.body.variants.length > 0) {
      await ProductVariant.insertMany(
        req.body.variants.map((v: Record<string, unknown>) => ({ ...v, productId: product._id }))
      );
    }

    await invalidateCatalogCaches(product.slug);
    sendSuccess(res, product, 'Product created successfully', 201);
  })
);

router.patch(
  '/:id',
  authenticate,
  authorize(UserRole.SELLER, UserRole.ADMIN),
  validate(updateProductSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const product = await Product.findOne({ _id: req.params.id, deletedAt: { $exists: false } });
    if (!product) throw AppError.notFound('Product not found.');

    if (req.user!.role === UserRole.SELLER && product.sellerId.toString() !== req.user!.sellerId) {
      throw AppError.forbidden('You can only modify your own products.');
    }

    const allowedFields = [
      'name',
      'brandName',
      'categoryId',
      'subcategoryId',
      'brandId',
      'shortDescription',
      'description',
      'originalPrice',
      'sellingPrice',
      'taxRate',
      'stock',
      'lowStockThreshold',
      'images',
      'specifications',
      'tags',
      'shippingInfo',
      'returnPolicy',
      'seo',
      'isFlashSale',
      'flashSaleEndsAt',
      'isNewArrival',
      'isTrending',
    ];

    for (const field of allowedFields) {
      if (field in req.body && req.body[field] !== undefined) {
        product.set(field, req.body[field]);
      }
    }

    if (req.user!.role === UserRole.ADMIN) {
      if (req.body.isFeatured !== undefined) product.isFeatured = req.body.isFeatured;
      if (req.body.status !== undefined) product.status = req.body.status;
    } else if (req.body.status === ProductStatus.DRAFT || req.body.status === ProductStatus.PENDING_APPROVAL) {
      product.status = req.body.status;
    }

    await product.save();
    await invalidateCatalogCaches(product.slug);
    sendSuccess(res, product, 'Product updated successfully');
  })
);

router.delete(
  '/:id',
  authenticate,
  authorize(UserRole.SELLER, UserRole.ADMIN),
  asyncHandler(async (req: Request, res: Response) => {
    const product = await Product.findOne({ _id: req.params.id, deletedAt: { $exists: false } });
    if (!product) throw AppError.notFound('Product not found.');

    if (req.user!.role === UserRole.SELLER && product.sellerId.toString() !== req.user!.sellerId) {
      throw AppError.forbidden('You can only archive your own products.');
    }

    product.deletedAt = new Date();
    product.status = ProductStatus.ARCHIVED;
    await product.save();
    await invalidateCatalogCaches(product.slug);
    sendSuccess(res, null, 'Product archived successfully');
  })
);

export default router;

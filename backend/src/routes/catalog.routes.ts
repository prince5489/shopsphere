import { Router, Request, Response } from 'express';
import slugify from 'slugify';
import { UserRole } from '@shopsphere/shared';
import { z } from 'zod';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/apiResponse';
import { AppError } from '../utils/AppError';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/rbac';
import { validate } from '../middleware/validate';
import { Brand, Category } from '../models';
import { cacheGet, CACHE_KEYS, cacheSet, invalidateCatalogCaches } from '../services/cache.service';

export const categoryRouter = Router();
export const brandRouter = Router();

const categoryBodySchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(80),
    description: z.string().max(500).optional(),
    imageUrl: z.string().optional(),
    icon: z.string().optional(),
    parentCategory: z.string().optional().nullable(),
    commissionRate: z.coerce.number().min(0).max(50).optional(),
    isFeatured: z.boolean().optional(),
    isActive: z.boolean().optional(),
    displayOrder: z.coerce.number().int().optional(),
  }),
});

categoryRouter.get(
  '/',
  asyncHandler(async (_req: Request, res: Response) => {
    const cached = await cacheGet(CACHE_KEYS.CATEGORIES);
    if (cached) return sendSuccess(res, cached, 'Categories retrieved (cached)');
    const categories = await Category.find({ isActive: true }).sort({ displayOrder: 1, name: 1 }).lean();
    await cacheSet(CACHE_KEYS.CATEGORIES, categories, 300);
    sendSuccess(res, categories, 'Categories retrieved');
  })
);

categoryRouter.post(
  '/',
  authenticate,
  authorize(UserRole.ADMIN),
  validate(categoryBodySchema),
  asyncHandler(async (req: Request, res: Response) => {
    const slug = slugify(req.body.name, { lower: true, strict: true });
    const category = await Category.create({ ...req.body, slug });
    await invalidateCatalogCaches();
    sendSuccess(res, category, 'Category created', 201);
  })
);

categoryRouter.patch(
  '/:id',
  authenticate,
  authorize(UserRole.ADMIN),
  asyncHandler(async (req: Request, res: Response) => {
    const category = await Category.findByIdAndUpdate(
      req.params.id,
      { $set: req.body },
      { new: true, runValidators: true }
    );
    if (!category) throw AppError.notFound('Category not found');
    await invalidateCatalogCaches();
    sendSuccess(res, category, 'Category updated');
  })
);

categoryRouter.delete(
  '/:id',
  authenticate,
  authorize(UserRole.ADMIN),
  asyncHandler(async (req: Request, res: Response) => {
    const category = await Category.findByIdAndDelete(req.params.id);
    if (!category) throw AppError.notFound('Category not found');
    await invalidateCatalogCaches();
    sendSuccess(res, null, 'Category deleted');
  })
);

const brandBodySchema = z.object({
  body: z.object({
    name: z.string().trim().min(1).max(80),
    description: z.string().max(500).optional(),
    logoUrl: z.string().optional(),
    isFeatured: z.boolean().optional(),
    isActive: z.boolean().optional(),
  }),
});

brandRouter.get(
  '/',
  asyncHandler(async (_req: Request, res: Response) => {
    const cached = await cacheGet(CACHE_KEYS.BRANDS);
    if (cached) return sendSuccess(res, cached, 'Brands retrieved (cached)');
    const brands = await Brand.find({ isActive: true }).sort({ name: 1 }).lean();
    await cacheSet(CACHE_KEYS.BRANDS, brands, 300);
    sendSuccess(res, brands, 'Brands retrieved');
  })
);

brandRouter.post(
  '/',
  authenticate,
  authorize(UserRole.ADMIN),
  validate(brandBodySchema),
  asyncHandler(async (req: Request, res: Response) => {
    const slug = slugify(req.body.name, { lower: true, strict: true });
    const brand = await Brand.create({ ...req.body, slug });
    await invalidateCatalogCaches();
    sendSuccess(res, brand, 'Brand created', 201);
  })
);

brandRouter.delete(
  '/:id',
  authenticate,
  authorize(UserRole.ADMIN),
  asyncHandler(async (req: Request, res: Response) => {
    const brand = await Brand.findByIdAndDelete(req.params.id);
    if (!brand) throw AppError.notFound('Brand not found');
    await invalidateCatalogCaches();
    sendSuccess(res, null, 'Brand deleted');
  })
);

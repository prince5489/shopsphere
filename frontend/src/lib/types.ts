export interface UserDTO {
  _id: string;
  name: string;
  email: string;
  phone?: string;
  role: 'customer' | 'seller' | 'admin';
  status: string;
  avatarUrl?: string;
  isEmailVerified: boolean;
  createdAt?: string;
}

export interface SellerDTO {
  _id: string;
  userId: string;
  storeName: string;
  storeSlug: string;
  description?: string;
  logoUrl?: string;
  businessEmail: string;
  businessPhone: string;
  status: 'pending' | 'approved' | 'rejected' | 'suspended';
  commissionRate: number;
  ratingAverage: number;
  ratingCount: number;
  totalSalesCount: number;
  totalRevenue: number;
  businessAddress?: {
    line1: string;
    city: string;
    state: string;
    pinCode: string;
  };
}

export interface CategoryDTO {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  imageUrl?: string;
  icon?: string;
  isFeatured?: boolean;
}

export interface BrandDTO {
  _id: string;
  name: string;
  slug: string;
  logoUrl?: string;
}

export interface BannerDTO {
  _id: string;
  title: string;
  subtitle?: string;
  ctaLabel?: string;
  ctaLink?: string;
  imageUrl: string;
  badgeText?: string;
}

export interface ProductDTO {
  _id: string;
  name: string;
  slug: string;
  sku: string;
  brandName: string;
  shortDescription: string;
  description: string;
  originalPrice: number;
  sellingPrice: number;
  discountPercentage: number;
  stock: number;
  reservedStock?: number;
  lowStockThreshold?: number;
  images: Array<{ url: string; alt?: string; isPrimary?: boolean }>;
  specifications?: Array<{ label: string; value: string }>;
  categoryId?: CategoryDTO | string;
  sellerId?: SellerDTO | string;
  status: string;
  isFeatured?: boolean;
  isFlashSale?: boolean;
  flashSaleEndsAt?: string;
  isNewArrival?: boolean;
  isTrending?: boolean;
  ratingAverage: number;
  ratingCount: number;
  ratingDistribution?: Record<string, number>;
  salesCount: number;
  shippingInfo?: {
    estimatedDaysMin: number;
    estimatedDaysMax: number;
    isExpressAvailable: boolean;
    freeShipping: boolean;
  };
  returnPolicy?: {
    isReturnable: boolean;
    returnWindowDays: number;
    description: string;
  };
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: PaginationMeta;
  errors?: Array<{ field?: string; message: string }>;
}

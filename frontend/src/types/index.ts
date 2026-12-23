export type UserRole = 'customer' | 'admin';

export interface UserAddress {
  street?: string;
  city?: string;
  postalCode?: string;
  country?: string;
}

export interface User {
  _id?: string;
  id?: string;
  name: string;
  email: string;
  phone?: string;
  gender?: string;
  role: UserRole;
  isActive?: boolean;
  address?: UserAddress;
  createdAt?: string;
  updatedAt?: string;
}

export interface AuthUserSummary {
  id: string;
  name: string;
  role: UserRole;
}

export interface AuthResponse {
  user: AuthUserSummary;
  accessToken: string;
}

export interface ProductImage {
  url: string;
  publicId?: string;
  isPrimary?: boolean;
}

export interface Product {
  _id: string;
  name: string;
  brand: string;
  category: string;
  price: number;
  discount: number;
  stock: number;
  lowStockThreshold?: number;
  costPrice?: number;
  description?: string;
  specs?: Record<string, string | number | boolean>;
  images?: ProductImage[];
  isActive?: boolean;
  averageRating?: number;
  reviewCount?: number;
  finalPrice?: number;
  sale?: SaleInfo | null;
  createdAt?: string;
  updatedAt?: string;
}

export type SaleStatus = 'scheduled' | 'live' | 'ended' | 'paused';

export interface SaleInfo {
  discount: number;
  eventId: string;
  title: string;
  slug: string;
  endsAt: string;
  saleStock: number;
  soldCount: number;
  remaining: number | null;
  soldPercent: number | null;
  perUserLimit: number;
  themeColor: string;
  badgeText?: string;
}

export interface SaleEventSummary {
  _id: string;
  title: string;
  slug: string;
  tagline: string;
  badgeText: string;
  themeColor: string;
  bannerImage: string;
  startDate: string;
  endDate: string;
  showSplash?: boolean;
  isActive?: boolean;
  status: SaleStatus;
  maxDiscount?: number;
  productCount: number;
  products?: Product[];
}

export interface ActiveSalesResponse {
  serverNow: string;
  live: SaleEventSummary[];
  upcoming: SaleEventSummary | null;
}

export interface SaleDetailResponse {
  serverNow: string;
  event: SaleEventSummary;
  categories: Array<{ name: string; count: number }>;
  products: Product[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

export interface AdminSaleItem {
  product: string | Product;
  discountPercentage: number;
  saleStock: number;
  soldCount: number;
  perUserLimit: number;
}

export interface AdminSaleEvent {
  _id: string;
  title: string;
  slug: string;
  tagline: string;
  badgeText: string;
  bannerImage: string;
  themeColor: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
  showSplash: boolean;
  status: SaleStatus;
  productCount: number;
  totalSoldUnits: number;
  items: AdminSaleItem[];
}

export interface Category {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  imageUrl?: string;
}

export interface Offer {
  _id: string;
  title: string;
  slug?: string;
  description?: string;
  discountPercentage: number;
  startDate: string;
  endDate: string;
  isActive: boolean;
  bannerImage?: string;
  themeColor?: string;
  status?: SaleStatus;
  productCount?: number | null;
  stats?: {
    unitsSold: number;
    revenue: number;
  };
  applicableProducts?: Array<string | Product>;
}

export interface DailyUpdate {
  _id: string;
  title: string;
  content: string;
  publishedDate?: string;
  createdAt?: string;
}

export interface StoreInfo {
  storeName: string;
  address: string;
  googleMapsCoordinates: {
    lat: number;
    lng: number;
  };
  openingHours: string;
  phone: string;
  phones?: string[];
}

export type OrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Processing'
  | 'Shipped'
  | 'Delivered'
  | 'Cancelled';

export interface OrderItem {
  product: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  discountPercent: number;
  saleEventId?: string | null;
  saleTitle?: string;
  saleDiscount?: number;
  offerId?: string | null;
  offerTitle?: string;
  lineTotal: number;
}

export interface ShippingAddress {
  street: string;
  city: string;
  postalCode?: string;
  country?: string;
  phone?: string;
}

export interface Order {
  _id: string;
  orderNumber: string;
  user: string | Pick<User, '_id' | 'name' | 'email' | 'phone'>;
  customerName: string;
  items: OrderItem[];
  totalAmount: number;
  status: OrderStatus;
  notices?: string[];
  shippingAddress: ShippingAddress;
  createdAt: string;
  updatedAt?: string;
}

export interface Invoice {
  _id: string;
  invoiceNumber: string;
  order: string;
  orderNumber: string;
  customerName: string;
  items: Array<{
    productName: string;
    quantity: number;
    unitPrice: number;
    discountPercent: number;
    lineTotal: number;
  }>;
  grandTotal: number;
  generatedAt: string;
}

export interface Review {
  _id: string;
  product: string | Pick<Product, '_id' | 'name'>;
  user: string | Pick<User, '_id' | 'name' | 'email'>;
  rating: number;
  comment: string;
  isApproved: boolean;
  isHidden: boolean;
  createdAt: string;
}

export interface CartItem {
  product: {
    _id: string;
    name: string;
    brand: string;
    category: string;
    price: number;
    discount: number;
    effectiveUnitPrice: number;
    stock: number;
    images: ProductImage[];
    sale?: SaleInfo | null;
  };
  quantity: number;
  lineTotal: number;
}

export interface Cart {
  items: CartItem[];
  subtotal: number;
}

export interface DashboardSummary {
  totalProducts: number;
  lowStockCount: number;
  lowStockProducts: Array<{
    _id: string;
    name: string;
    stock: number;
    lowStockThreshold: number;
  }>;
  totalCustomers: number;
  totalOrders: number;
  pendingOrders: number;
  totalRevenue: number;
  recentOrders: Array<{
    _id: string;
    orderNumber: string;
    customerName: string;
    totalAmount: number;
    status: OrderStatus;
    createdAt: string;
  }>;
}

export interface SalesSummary {
  totalRevenue: number;
  totalOrders: number;
  averageOrderValue: number;
  ordersByStatus: Record<string, number>;
}

export interface DailyRevenuePoint {
  date: string;
  revenue: number;
  orders: number;
}

export interface AdminNotification {
  _id: string;
  type: 'LOW_STOCK' | 'NEW_ORDER' | 'GENERAL';
  message: string;
  relatedId?: string;
  isRead: boolean;
  createdAt: string;
}

export interface LowStockAlert {
  _id: string;
  productName: string;
  remainingQty: number;
  isResolved: boolean;
  createdAt: string;
}

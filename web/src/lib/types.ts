export type Variant = { sku: string; size: string; color: string; colorHex: string; stock: number };

export type Category = { _id: string; name: string; slug: string; description?: string; productCount?: number };

export type Product = {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  category: Category;
  gender: "women" | "men" | "unisex";
  price: number;
  mrp: number;
  images: string[];
  fabric?: string;
  tags: string[];
  variants: Variant[];
  featured: boolean;
  active: boolean;
  soldCount: number;
  weightKg?: number;
};

export type ProductList = { items: Product[]; total: number; page: number; pages: number };

export type Address = {
  _id?: string;
  name: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
  isDefault?: boolean;
};

export type User = {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: "customer" | "admin";
  addresses: Address[];
  notifyWhatsapp: boolean;
};

export type CartLine = {
  product: string;
  slug: string;
  name: string;
  sku: string;
  size: string;
  color: string;
  colorHex?: string;
  image: string;
  price: number;
  mrp: number;
  qty: number;
  stock: number;
  lineTotal: number;
};

export type Pricing = { subtotal: number; discount: number; shipping: number; codFee: number; total: number; gst: number };

export type Cart = {
  lines: CartLine[];
  problems: { sku: string; message: string }[];
  coupon: { code: string; discount: number; description?: string } | null;
  couponError: string | null;
  pricing: Pricing;
  freeShippingAbove: number;
};

export type OrderStatus =
  | "pending_payment"
  | "confirmed"
  | "packed"
  | "shipped"
  | "out_for_delivery"
  | "delivered"
  | "cancelled"
  | "returned";

export type Order = {
  _id: string;
  orderNumber: string;
  user: string | { _id: string; name: string; email: string; phone?: string };
  items: { product: string; name: string; sku: string; size: string; color: string; image: string; price: number; qty: number; lineTotal: number }[];
  shippingAddress: Address;
  pricing: Pricing;
  coupon?: { code: string; discount: number };
  paymentMethod: "online" | "cod";
  payment: { status: string; provider?: string; providerOrderId?: string; paymentId?: string; paidAt?: string };
  status: OrderStatus;
  history: { status: string; note?: string; at: string }[];
  shipment?: { provider: string; awb: string; courier: string; trackingUrl: string; events: { status: string; location: string; at: string }[] };
  invoiceNumber?: string;
  createdAt: string;
};

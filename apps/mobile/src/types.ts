export type Vendor = {
  id: string; name: string; slug: string; vendor_type: string; description?: string | null;
  verification_level: string; currency: string; status: string; status_updated_at?: string | null;
  delivery_enabled: boolean; delivery_fee: string | number; delivery_radius_m: number;
};
export type NearbyVendor = {
  id: string; name: string; slug: string; vendor_type: string; verification_level: string; status: string;
  distance_meters: number; latitude: number; longitude: number; location_type: "fixed" | "scheduled" | "live";
  location_freshness: "live" | "fixed"; location_label?: string | null; accuracy_m?: number | null; location_updated_at: string;
};
export type MenuItem = {
  id: string; vendor_id: string; category_id?: string | null; category_name?: string | null;
  name: string; description?: string | null; price: string | number; currency: string;
  is_vegetarian?: boolean | null; spice_level?: number | null; prep_time_minutes: number;
  serving_size: string | null; is_house_special: boolean; is_available: boolean; updated_at: string;
};
export type Review = {
  id: string; vendor_id: string; user_id: string; display_name: string; food_rating: number;
  hygiene_rating: number; value_rating: number; overall_rating: number; comment?: string | null;
  helpful_count: number; created_at: string; updated_at: string;
};
export type SearchResult = {
  result_type: "vendor" | "food"; vendor_id: string; vendor_name: string; vendor_type: string;
  verification_level: string; status: string; distance_meters?: number | null; latitude?: number | null;
  longitude?: number | null; location_type?: "fixed" | "scheduled" | "live" | null; location_updated_at?: string | null;
  location_label?: string | null;
  menu_item_id?: string | null; menu_item_name?: string | null; price?: string | number | null; currency: string;
};
export type User = { id: string; email: string; display_name: string; preferred_language: string; platform_role: "user" | "moderator" | "admin" };
export type NotificationResponse = { id: string; category: string; title: string; body: string; data: Record<string, unknown>; created_at: string; read_at?: string | null };
export type OrderItem = { id: string; menu_item_id: string | null; item_name: string; unit_price: string | number; quantity: number; line_total: string | number };
export type FoodOrder = { id: string; vendor_id: string; vendor_name: string; customer_id: string; customer_name: string; status: "placed" | "accepted" | "preparing" | "ready" | "completed" | "rejected" | "cancelled"; fulfillment_type: "pickup" | "delivery"; payment_method: "pay_at_vendor" | "cash_on_delivery"; subtotal: string | number; delivery_fee: string | number; total: string | number; delivery_address: string | null; delivery_latitude: number | null; delivery_longitude: number | null; customer_note: string | null; created_at: string; updated_at: string; items: OrderItem[] };

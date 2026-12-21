export type RootStackParamList = {
  Tabs: undefined;
  FoodTrail: { latitude: number; longitude: number; area: string };
  Vendor: { vendorId: string; name?: string };
  Login: undefined;
  Register: undefined;
  AccountSettings: undefined;
  AdminDashboard: undefined;
  Moderation: undefined;
  DriverDeliveries: undefined;
  CreateVendor: undefined;
  VendorMenu: { vendorId: string; name: string };
  VendorSchedule: { vendorId: string; name: string };
  DeleteAccount: undefined;
  Notifications: undefined;
};
export type TabParamList = { Home: undefined; Map: undefined; Search: undefined; Saved: undefined; Profile: undefined };

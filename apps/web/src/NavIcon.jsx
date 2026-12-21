import {
  MdAdd, MdAdminPanelSettings, MdArrowBack, MdArrowForward, MdCheck, MdChevronRight, MdClose,
  MdCurrencyRupee, MdExpandMore, MdFavorite, MdLanguage, MdLocalCafe, MdLocalFireDepartment, MdLocalOffer, MdLocationOn,
  MdMap, MdMyLocation, MdOpenInNew, MdOutlinePerson, MdReceiptLong, MdRefresh, MdRemove, MdRestaurant,
  MdRoute, MdSearch, MdShoppingBag, MdStar, MdTimer, MdVisibility, MdVisibilityOff, MdWarning,
} from "react-icons/md";

const icons = {
  nearby: MdLocationOn, trending: MdLocalFireDepartment, map: MdMap, trail: MdRoute,
  orders: MdReceiptLong, admin: MdAdminPanelSettings, account: MdOutlinePerson,
  globe: MdLanguage, show: MdVisibility, hide: MdVisibilityOff, search: MdSearch,
  offer: MdLocalOffer, arrow: MdArrowForward, back: MdArrowBack, chevron: MdExpandMore,
  right: MdChevronRight, close: MdClose, add: MdAdd, remove: MdRemove, check: MdCheck,
  external: MdOpenInNew, cart: MdShoppingBag, timer: MdTimer, warning: MdWarning,
  locate: MdMyLocation, refresh: MdRefresh, favorite: MdFavorite, star: MdStar,
  food: MdRestaurant, cafe: MdLocalCafe, rupee: MdCurrencyRupee,
};

// Decorative: the surrounding text or control supplies each accessible name.
export default function NavIcon({name, className = "", size = 16}) {
  const Glyph = icons[name];
  return Glyph ? <Glyph className={("nav-icon " + className).trim()} size={size} aria-hidden="true" focusable="false" /> : null;
}

import NavIcon from "./NavIcon";

export default function HeaderProfileButton({displayName, profileLabel, onOpen}) {
    const name = typeof displayName === "string" ? displayName.trim() : "";
    return (
        <button type="button" className="orders-link header-profile" onClick={onOpen}
            aria-label={name ? profileLabel + ": " + name : profileLabel}
            title={name || undefined}>
            <NavIcon name="account"/>
            <bdi className="header-profile-name">{name || profileLabel}</bdi>
        </button>
    );
}
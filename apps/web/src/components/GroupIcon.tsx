import { BriefcaseBusiness, Car, House, PartyPopper, Plane, TreePalm, Users, UtensilsCrossed, type LucideIcon } from "lucide-react";

/** Oznake grupe se i dalje spremaju kao emoji (kompatibilno sa serverom i mobilnom aplikacijom),
 *  a prikazuju se kao ikone u stilu aplikacije: emoji izgledaju drukčije na svakom uređaju i ne prate temu. */
export const GROUP_ICONS: { value: string; Icon: LucideIcon; label: string }[] = [
  { value: "👥", Icon: Users, label: "Ekipa" },
  { value: "🏠", Icon: House, label: "Stan" },
  { value: "🍽️", Icon: UtensilsCrossed, label: "Hrana" },
  { value: "✈️", Icon: Plane, label: "Putovanje" },
  { value: "🎉", Icon: PartyPopper, label: "Zabava" },
  { value: "🏖️", Icon: TreePalm, label: "Odmor" },
  { value: "🚗", Icon: Car, label: "Auto" },
  { value: "💼", Icon: BriefcaseBusiness, label: "Posao" },
];
const byValue = new Map(GROUP_ICONS.map((x) => [x.value, x.Icon]));

export function GroupIcon({ avatar, name, size = 22 }: { avatar?: string | null; name: string; size?: number }) {
  if (avatar && /^(data:image\/|https?:)/.test(avatar))
    return <img src={avatar} alt="" style={{ display: "block", width: "100%", height: "100%", objectFit: "cover", borderRadius: "inherit" }} />;
  const Icon = avatar ? byValue.get(avatar) : undefined;
  if (Icon) return <Icon size={size} strokeWidth={2} aria-hidden="true" />;
  return <>{(name || "?").trim().charAt(0).toUpperCase()}</>;
}

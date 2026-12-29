import { Info } from "@phosphor-icons/react/dist/csr/Info";
import { MapTrifold } from "@phosphor-icons/react/dist/csr/MapTrifold";
import { Radio } from "@phosphor-icons/react/dist/csr/Radio";

export type Tab = "map" | "stations" | "about";

const TABS = [
  { id: "map", label: "Map", Icon: MapTrifold },
  { id: "stations", label: "Stations", Icon: Radio },
  { id: "about", label: "About", Icon: Info },
] as const;

export function TabBar({ tab, onChange }: { tab: Tab; onChange: (tab: Tab) => void }) {
  return (
    <nav className="tabbar" aria-label="Screens">
      <ul>
        {TABS.map(({ id, label, Icon }) => (
          <li key={id}>
            <button
              type="button"
              aria-current={tab === id ? "page" : undefined}
              onClick={() => onChange(id)}
            >
              <Icon size={24} weight={tab === id ? "fill" : "regular"} aria-hidden="true" />
              <span>{label}</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

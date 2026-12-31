import { useEffect, useRef, type CSSProperties } from "react";

/**
 * Real recalled products, cut out of the photos in their own recall notices.
 * `code` is a model number the notice prints. Those without one can only ever
 * come back as "Possible match".
 */
type Thing = {
  file: string;
  name: string;
  code: string;
  /** Place and size on a wide screen, then on a phone. Off when missing. */
  at: CSSProperties;
  phone?: CSSProperties;
  /** How near it hangs: nearer ones move more with the pointer. */
  z: number;
  blur?: number;
  tilt?: number;
  pace?: number;
  spin?: boolean;
  low?: boolean;
};

const THINGS: Thing[] = [
  {
    file: "saw-blade",
    name: "DEWALT circular saw blade",
    code: "DWA11080",
    at: { left: "-5%", bottom: "-7%", width: "25%" },
    phone: { left: "-18%", bottom: "-3%", width: "44%" },
    z: 1.5,
    spin: true,
    low: true,
  },
  {
    file: "power-bank",
    name: "Anker power bank",
    code: "A1263",
    at: { left: "7%", top: "11%", width: "15.5%" },
    phone: { left: "-8%", top: "15%", width: "35%" },
    z: 1.1,
    tilt: -6,
    pace: 13,
  },
  {
    file: "hair-dryer",
    name: "Remington hair dryer",
    code: "D3190DCDN",
    at: { right: "4%", top: "7%", width: "15%" },
    phone: { right: "-7%", top: "14%", width: "34%" },
    z: 1.2,
    tilt: 8,
    pace: 16,
  },
  {
    file: "heater",
    name: "DREO space heater",
    code: "DR-HSH015",
    at: { right: "-3%", bottom: "-6%", width: "20%" },
    phone: { right: "-12%", bottom: "-4%", width: "40%" },
    z: 1.5,
    tilt: 4,
    pace: 15,
    low: true,
  },
  {
    file: "hoverboard",
    name: "Hover-1 Superfly hoverboard",
    code: "H1-SPFY",
    at: { left: "27%", top: "6%", width: "14%" },
    z: 0.6,
    blur: 0.6,
    tilt: -5,
    pace: 17,
  },
  {
    file: "helmet",
    name: "FIODAY kids bicycle helmet",
    code: "",
    at: { right: "26%", top: "9.5%", width: "8.5%" },
    phone: { left: "41%", top: "14%", width: "19%" },
    z: 0.6,
    blur: 0.5,
    tilt: 7,
    pace: 12,
  },
  {
    file: "kettle",
    name: "Wolfgang Puck petite tea kettle",
    code: "",
    at: { left: "24%", bottom: "2%", width: "10%" },
    phone: { left: "36%", bottom: "0%", width: "24%" },
    z: 0.9,
    tilt: 5,
    pace: 14,
    low: true,
  },
  {
    file: "watch",
    name: "Fitbit Ionic watch",
    code: "FB503",
    at: { right: "21%", bottom: "4%", width: "7.5%" },
    z: 0.9,
    tilt: -9,
    pace: 13,
    low: true,
  },
  {
    file: "air-fryer",
    name: "COSORI air fryer",
    code: "CP158-AF",
    at: { right: "2.5%", top: "46%", width: "8.5%" },
    z: 0.55,
    blur: 1.2,
    tilt: 3,
    pace: 18,
  },
  {
    file: "vacuum",
    name: "Brookstone TurboVac vacuum",
    code: "BSBVAC301",
    at: { left: "2.5%", top: "44%", width: "5%" },
    z: 0.55,
    blur: 1,
    tilt: 10,
    pace: 16,
  },
  {
    file: "miter-saw",
    name: "DeWALT miter saw",
    code: "DWS780",
    at: { left: "42%", bottom: "0%", width: "11%" },
    z: 0.45,
    blur: 1.4,
    tilt: -2,
    pace: 19,
    low: true,
  },
  {
    file: "bouncer",
    name: "Kidsview infant bouncer",
    code: "",
    at: { right: "35%", bottom: "3%", width: "7.5%" },
    z: 0.45,
    blur: 1.4,
    tilt: 3,
    pace: 15,
    low: true,
  },
];

export function Things({
  onPick,
}: {
  onPick: (name: string, code: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);

  // The nearer a product hangs, the more it moves against the pointer.
  useEffect(() => {
    const el = box.current;
    if (
      !el ||
      !window.matchMedia(
        "(hover: hover) and (prefers-reduced-motion: no-preference)",
      ).matches
    )
      return;
    let x = 0,
      y = 0,
      tx = 0,
      ty = 0,
      frame = 0;
    const step = () => {
      x += (tx - x) * 0.07;
      y += (ty - y) * 0.07;
      el.style.setProperty("--mx", x.toFixed(4));
      el.style.setProperty("--my", y.toFixed(4));
      frame =
        Math.abs(tx - x) + Math.abs(ty - y) > 0.002
          ? requestAnimationFrame(step)
          : 0;
    };
    const move = (e: PointerEvent) => {
      tx = (e.clientX / window.innerWidth) * 2 - 1;
      ty = (e.clientY / window.innerHeight) * 2 - 1;
      if (!frame) frame = requestAnimationFrame(step);
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      window.removeEventListener("pointermove", move);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div
      ref={box}
      className="things"
      role="group"
      aria-label="Real recalled products to try"
    >
      {THINGS.map((t) => (
        <button
          key={t.file}
          type="button"
          onClick={() => onPick(t.name, t.code)}
          aria-label={`Check ${t.name}${t.code ? `, model ${t.code}` : ""}`}
          className={`thing ${t.spin ? "spin" : ""} ${t.low ? "low" : ""} ${t.phone ? "" : "wide-only"}`}
          style={
            {
              "--at-left": t.at.left ?? "auto",
              "--at-right": t.at.right ?? "auto",
              "--at-top": t.at.top ?? "auto",
              "--at-bottom": t.at.bottom ?? "auto",
              "--at-width": t.at.width,
              "--ph-left": t.phone?.left ?? "auto",
              "--ph-right": t.phone?.right ?? "auto",
              "--ph-top": t.phone?.top ?? "auto",
              "--ph-bottom": t.phone?.bottom ?? "auto",
              "--ph-width": t.phone?.width,
              "--z": t.z,
              "--blur": `${t.blur ?? 0}px`,
              "--tilt": `${t.tilt ?? 0}deg`,
              "--pace": `${t.pace ?? 14}s`,
            } as CSSProperties
          }
        >
          <img src={`/things/${t.file}.webp`} alt="" draggable={false} />
          <span className="tag" aria-hidden>
            <span className="block text-sm font-semibold leading-tight">
              {t.name}
            </span>
            {t.code && (
              <span className="mt-1 block font-mono text-xs">{t.code}</span>
            )}
          </span>
        </button>
      ))}
    </div>
  );
}

/* The delivery options form's pictures (components/Delivery.tsx, deliveryOptions.css): owner's final art, 16 Dec 2026,
   from Downloads/Bastah-delivery-options-demo.html, byte for byte but for the attribute names React needs (class ->
   className, stroke-width -> strokeWidth, ...). Its colours are the owner's art (hex on purpose, CLAUDE.md exception):
   the van is dark with a green stripe (another company), the scooter purple (Bastah's). Never redraw or recolour them. */

/** His own courier's card: a dark delivery van and the three lines behind it */
export const VanArt = () => (
  <svg className="do-art do-van" viewBox="5 110 70 42" aria-hidden="true">
    <g className="do-ride"><rect x="26" y="114" width="30" height="27" rx="3" fill="#1F0433" /><path d="M8 141V130L14 122H26V141Z" fill="#3C1C54" /><path d="M12.500 130.500L16.200 125.500H22V130.500Z" fill="#EADBFF" /><circle cx="17" cy="145.500" r="5.500" fill="#1F0433" /><circle cx="45" cy="145.500" r="5.500" fill="#1F0433" /><circle cx="17" cy="145.500" r="1.800" fill="#FFFFFF" /><circle cx="45" cy="145.500" r="1.800" fill="#FFFFFF" /><rect x="26" y="126" width="30" height="5" fill="#9EEC98" /></g>
    <path className="do-speed" d="M62 121 h9 M60 131 h13 M63 141 h8" fill="none" stroke="#D9C2FF" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
);

/** Bastah Ship's card: the purple scooter with its parcel (its lines show only while it is picked) */
export const ScooterArt = () => (
  <svg className="do-art do-scoot" viewBox="3 104 72 50" aria-hidden="true">
    <g className="do-ride"><rect x="34" y="109" width="22" height="19" rx="3" fill="#AE72FF" /><rect x="43" y="109" width="4" height="19" fill="#6D33D6" /><path d="M12 145L19 121M14 121.5L24 119" fill="none" stroke="#1F0433" strokeWidth="3.5" strokeLinecap="round" /><path d="M19.5 125L23 140H40" fill="none" stroke="#6D33D6" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" /><path d="M30 133H43V141H30Z" fill="#6D33D6" /><rect x="27" y="128.5" width="17" height="5" rx="2.5" fill="#1F0433" /><circle cx="12" cy="145" r="6" fill="#1F0433" /><circle cx="42" cy="145" r="6" fill="#1F0433" /><circle cx="12" cy="145" r="2" fill="#FFFFFF" /><circle cx="42" cy="145" r="2" fill="#FFFFFF" /></g>
    <path className="do-speed" d="M64 118 h8 M62 128 h12 M65 138 h7" fill="none" stroke="#D9C2FF" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
);

/** The pickup row: the small stall at its end */
export const StallArt = () => (
  <svg className="do-stall" viewBox="45 14 150 140" aria-hidden="true"><g><rect x="70" y="44" width="5" height="52" fill="#1F0433" /><rect x="165" y="44" width="5" height="52" fill="#1F0433" /><rect x="66" y="106" width="108" height="45" fill="#AE72FF" /><rect x="58" y="96" width="124" height="12" rx="4" fill="#6D33D6" /></g><g><rect x="92" y="119" width="56" height="20" rx="10" fill="#FFFFFF" /><circle cx="104" cy="129" r="5" fill="#6D33D6" /><rect x="114" y="126.5" width="26" height="5" rx="2.5" fill="#1F0433" /></g><g><rect x="108" y="76" width="22" height="20" rx="3" fill="#9EEC98" /><rect x="117" y="76" width="4" height="20" fill="#1F0433" /></g><g><circle cx="146" cy="86" r="10" fill="#6D33D6" /></g><g><path d="M64 18H80L70 44H50Z" fill="#6D33D6" /><path d="M50 43.5H70A10 8 0 0 1 50 43.5Z" fill="#6D33D6" /></g><g><path d="M80 18H96L90 44H70Z" fill="#AE72FF" /><path d="M70 43.5H90A10 8 0 0 1 70 43.5Z" fill="#AE72FF" /></g><g><path d="M96 18H112L110 44H90Z" fill="#6D33D6" /><path d="M90 43.5H110A10 8 0 0 1 90 43.5Z" fill="#6D33D6" /></g><g><path d="M112 18H128L130 44H110Z" fill="#AE72FF" /><path d="M110 43.5H130A10 8 0 0 1 110 43.5Z" fill="#AE72FF" /></g><g><path d="M128 18H144L150 44H130Z" fill="#6D33D6" /><path d="M130 43.5H150A10 8 0 0 1 130 43.5Z" fill="#6D33D6" /></g><g><path d="M144 18H160L170 44H150Z" fill="#AE72FF" /><path d="M150 43.5H170A10 8 0 0 1 150 43.5Z" fill="#AE72FF" /></g><g><path d="M160 18H176L190 44H170Z" fill="#6D33D6" /><path d="M170 43.5H190A10 8 0 0 1 170 43.5Z" fill="#6D33D6" /></g></svg>
);

/** The amber warning's mark */
export const WarnMark = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" /><path d="M12 9v4" /><path d="M12 17h.01" /></svg>
);

/** A plain purple tick (Bastah Ship's points) and the pickup box's white tick */
export const TickMark = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5" /></svg>
);

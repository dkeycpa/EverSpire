import * as Dialog from "@radix-ui/react-dialog";
import { publicAsset } from "@/lib/public-asset";
import { GhostButton } from "./ui";

export function HallOfLegends() {
  return (
    <Dialog.Root>
      <div className="ever-village-legends">
        <img src={publicAsset("/hall-of-legends.svg")} alt="" />
        <Dialog.Trigger asChild>
          <button
            type="button"
            className="ever-village-hotspot ever-village-legends-door"
            aria-label="Enter the Hall of Legends"
          >
            <span>Hall of Legends</span>
          </button>
        </Dialog.Trigger>
      </div>
      <Dialog.Portal>
        <Dialog.Overlay className="card-vendor-backdrop" />
        <Dialog.Content className="card-vendor-window hall-of-legends-window">
          <header className="card-vendor-header flex-wrap">
            <Dialog.Title className="font-display text-2xl sm:text-3xl">Hall of Legends</Dialog.Title>
            <Dialog.Close asChild>
              <GhostButton type="button">Return to Village</GhostButton>
            </Dialog.Close>
          </header>
          <div className="card-vendor-stock overscroll-contain">
            <p className="font-display text-xl text-primary">Glory awaits those who dare.</p>
            <Dialog.Description className="mt-3 text-sm leading-relaxed text-[#e6d4b2]">
              The Hall of Legends is home to extraordinary adversaries whose defeat demands more than strength alone. Assemble your company, master your tactics, and face the most formidable foes EverSpire has to offer.
            </Dialog.Description>
            <section aria-labelledby="elite-boss-title" className="card-vendor-item mt-5">
              <h3 id="elite-boss-title" className="font-display text-lg">Elite Boss Encounters</h3>
              <p className="text-sm text-[#d8b46e]">Coming Soon</p>
            </section>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

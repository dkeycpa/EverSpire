import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { ArrowLeft } from "lucide-react";
import { useGame } from "@/game/store";
import { GhostButton, PrimaryButton } from "./ui";

export function AbandonAscension() {
  const abandon = useGame((state) => state.abandonAscension);
  return (
    <AlertDialog.Root>
      <AlertDialog.Trigger asChild>
        <GhostButton type="button" className="run-map-village-link"><ArrowLeft size={15} /> Village</GhostButton>
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="card-vendor-backdrop" />
        <AlertDialog.Content className="card-vendor-window expedition-equipment-window">
          <div className="card-vendor-stock grid gap-3 overscroll-contain">
            <AlertDialog.Title className="font-display text-2xl">Abandon this Ascension expedition?</AlertDialog.Title>
            <AlertDialog.Description className="text-sm text-muted">
              Returning to the Home Village ends this attempt. You keep earned credits, equipment, and earlier completions. Credits spent and supplies used stay spent. Use Save and exit on the map if you plan to resume.
            </AlertDialog.Description>
            <div className="flex flex-wrap gap-2">
              <AlertDialog.Cancel asChild><GhostButton type="button">Continue expedition</GhostButton></AlertDialog.Cancel>
              <AlertDialog.Action asChild><PrimaryButton type="button" onClick={abandon}>Abandon and return</PrimaryButton></AlertDialog.Action>
            </div>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

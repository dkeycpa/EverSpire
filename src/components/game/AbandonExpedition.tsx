import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { ArrowLeft } from "lucide-react";
import { useGame } from "@/game/store";
import { GhostButton, PrimaryButton } from "./ui";

export function AbandonExpedition() {
  const abandon = useGame((state) => state.abandonExpedition);
  return (
    <AlertDialog.Root>
      <AlertDialog.Trigger asChild>
        <GhostButton type="button" className="min-h-11 px-2 text-xs" aria-label="Abandon Expedition"><ArrowLeft size={15} /> Abandon</GhostButton>
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="card-vendor-backdrop" />
        <AlertDialog.Content className="card-vendor-window expedition-equipment-window">
          <div className="card-vendor-stock grid gap-3 overscroll-contain">
            <AlertDialog.Title className="font-display text-2xl">Abandon this expedition?</AlertDialog.Title>
            <AlertDialog.Description className="text-sm text-muted">
              Returning to the Home Village ends this attempt. You keep earned experience, credits, equipment, permanent cards, and earlier completions. Credits spent and supplies used stay spent. Use Save and exit on the map if you plan to resume.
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

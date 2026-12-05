import { createFileRoute } from "@tanstack/react-router";
import { EverSpire } from "@/components/game/EverSpire";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return <EverSpire />;
}

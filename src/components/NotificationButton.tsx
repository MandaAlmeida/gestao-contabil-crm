import { Bell } from "lucide-react";
import { NotificationType } from "./NotificationPanel";
import { useNotificationContext } from "@/contexts/NotificationContext";
import { cn } from "@/lib/utils";

interface NotificationButtonProps {
  onClick: () => void;
  className?: string;
  filterBy?: NotificationType[];
}

/** Sino da barra superior com contador vermelho. */
export function NotificationButton({ onClick, className = "", filterBy = ["all"] }: NotificationButtonProps) {
  const { notifications } = useNotificationContext();

  const filtradas =
    filterBy && filterBy.length && !filterBy.includes("all")
      ? notifications.filter((n: { type: NotificationType }) => filterBy.includes(n.type))
      : notifications;
  const count = filtradas.length;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={count > 0 ? `Notificações: ${count} pendentes` : "Notificações"}
      className={cn(
        "relative flex h-9 w-9 items-center justify-center rounded-md border border-input bg-card text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      <Bell className="h-[17px] w-[17px]" strokeWidth={1.8} />
      {count > 0 && (
        <span className="absolute -right-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-destructive px-1 text-[11px] font-bold tabular-nums text-white">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </button>
  );
}

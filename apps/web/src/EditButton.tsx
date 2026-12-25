import { Icon } from "./Icon";
import { Button, Hint } from "./ui";

export function EditButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Hint text={label} names>
      <Button
        type="button"
        aria-label={label}
        onClick={onClick}
        variant="ghost"
        size="icon"
        className="min-h-11 w-11 shrink-0"
      >
        <Icon>
          <path d="M10.5 2.5 13.5 5.5 5.5 13.5H2.5V10.5Z" />
          <path d="M9 4 12 7" />
        </Icon>
      </Button>
    </Hint>
  );
}

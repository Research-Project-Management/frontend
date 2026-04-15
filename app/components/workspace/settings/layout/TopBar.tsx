export default function TopBar({
  title,
  description,
  Icon,
}: {
  title: string;
  description?: string;
  Icon?: React.ComponentType<any>;
}) {
  return (
    <header className="flex items-center justify-between px-4 h-13 border-b border-border bg-background/80 backdrop-blur-md sticky top-0 z-10 shrink-0">
      <div
        className="flex items-center gap-2.5"
        style={{ paddingLeft: "var(--header-offset, 0px)" }}
      >
        {Icon && <Icon className="size-4.5 text-primary" />}
        <h1 className="text-sm font-semibold text-primary transition-all duration-300">
          {title}
        </h1>
      </div>
    </header>
  );
}

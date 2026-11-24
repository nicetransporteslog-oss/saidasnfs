import { Toaster as Sonner } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      position="top-center"
      className="toaster group !left-1/2 !top-1/2 !-translate-x-1/2 !-translate-y-1/2"
      toastOptions={{
        classNames: {
          toast:
            "group toast !min-w-[min(90vw,32rem)] !justify-center !rounded-2xl !border-white/25 !bg-[var(--cinza-escuro)] !px-8 !py-6 !text-center !text-2xl !font-bold !text-white !shadow-2xl group-[.toaster]:!bg-[var(--cinza-escuro)] group-[.toaster]:!text-white group-[.toaster]:!border-white/25",
          title: "!text-2xl !font-bold !text-white",
          description: "!text-lg !font-medium !text-white group-[.toast]:!text-white",
          actionButton: "group-[.toast]:!bg-white group-[.toast]:!text-black",
          cancelButton: "group-[.toast]:!bg-white/20 group-[.toast]:!text-white",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };

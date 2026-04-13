import { Shell } from "@/components/layout/Shell";

type AppLayoutProps = Readonly<{
  children: React.ReactNode;
}>;

export default function AppLayout({ children }: AppLayoutProps) {
  return <Shell>{children}</Shell>;
}

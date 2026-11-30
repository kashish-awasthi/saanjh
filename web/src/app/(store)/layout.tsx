import Header from "@/components/Header";
import Footer from "@/components/Footer";

// Shop pages share the header and footer. The admin panel lives outside this group
// and has its own layout, so it never renders them.
export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main className="flex-1">{children}</main>
      <Footer />
    </>
  );
}

import { NavLink, Outlet } from "react-router-dom";
import { cn } from "@/lib/utils";
import { UserMenu } from "@/components/UserMenu";

const NAV_LINKS = [
  { to: "/", label: "Dashboard", end: true },
  { to: "/transactions", label: "Transactions", end: false },
  { to: "/products", label: "Products", end: false },
  { to: "/warehouses", label: "Warehouses", end: false },
  { to: "/branches", label: "Branches", end: false },
  { to: "/profile", label: "Profile", end: false },
  { to: "/settings", label: "Settings", end: false },
];

export default function DashboardLayout() {
  return (
    <div className="min-h-screen bg-muted/20">
      <header className="flex items-center justify-between border-b border-border bg-background px-6 py-3">
        <div className="flex items-center gap-6">
          <span className="font-semibold">Warehouse Inventory</span>
          <nav className="flex items-center gap-1">
            {NAV_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) =>
                  cn(
                    "rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground",
                    isActive && "bg-muted text-foreground",
                  )
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>
        </div>
        <UserMenu />
      </header>
      <main className="p-6">
        <Outlet />
      </main>
    </div>
  );
}

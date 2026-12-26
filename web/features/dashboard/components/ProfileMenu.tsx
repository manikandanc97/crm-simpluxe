"use client";

import { useState } from "react";
import { ChevronDown, X, User, Settings, LogOut } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/shared/ui/alert-dialog";
import { useRouter } from "next/navigation";
import { useAuth } from "@/features/auth/components/auth-provider";
import { type OwnCompanyWorkspaceInfo } from "@/shared/lib/auth/tenant-context";

type ProfileMenuProps = {
  user: {
    name?: string;
    email?: string;
    role?: string;
    roleName?: string;
    displayName?: string;
    avatar?: string | null;
    isSuperAdmin?: boolean;
    ownCompanyWorkspace?: OwnCompanyWorkspaceInfo | null;
  } | null;
  initials: string;
};

export default function ProfileMenu({ user, initials }: ProfileMenuProps) {
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const router = useRouter();
  const { logout, access } = useAuth();

  const handleLogout = async () => {
    setShowLogoutConfirm(false);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    try {
      await Promise.race([
        logout(),
        new Promise((resolve) => setTimeout(resolve, 2000)),
      ]);
    } catch {
      // Ignore logout errors
    }
    if (typeof window !== "undefined") {
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- Intentional hard reload on logout to wipe all cached client/query state
      window.location.href = "/login?logout=success";
    } else {
      router.push("/login?logout=success");
    }
  };

  const displayName = user?.displayName || user?.name || "User";
  const roleDisplay = access?.roleName || user?.roleName || user?.role || "Admin";

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="flex items-center gap-1 rounded-lg p-0.5 transition-colors hover:ring-2 hover:ring-primary/20 outline-none focus-visible:ring-2 focus-visible:ring-ring/40 cursor-pointer"
            aria-label="User Profile Menu"
          >
            {user?.avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={user.avatar}
                alt={displayName}
                referrerPolicy="no-referrer"
                className="size-8 rounded-lg object-cover border border-border/70"
              />
            ) : (
              <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-xs font-semibold text-primary-foreground">
                {initials}
              </div>
            )}
            <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>

        <DropdownMenuContent className="w-56 rounded-xl p-1" align="end" sideOffset={8}>
          <DropdownMenuLabel className="px-2.5 py-2 font-normal">
            <div className="flex items-center gap-2.5">
              {user?.avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={user.avatar}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  className="size-9 shrink-0 rounded-lg object-cover border border-border"
                />
              ) : (
                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-xs font-semibold text-primary-foreground">
                  {initials}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-foreground leading-tight">
                  {displayName}
                </p>
                <p className="truncate text-xs text-muted-foreground leading-tight mt-0.5">
                  {roleDisplay}
                </p>
              </div>
            </div>
          </DropdownMenuLabel>

          <DropdownMenuSeparator />

          <DropdownMenuItem
            onClick={() => router.push("/settings?section=profile")}
            className="gap-2.5 rounded-lg px-2.5 py-2 text-sm cursor-pointer"
          >
            <User className="size-4 text-muted-foreground" />
            <span>My Profile</span>
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => router.push("/settings?section=general")}
            className="gap-2.5 rounded-lg px-2.5 py-2 text-sm cursor-pointer"
          >
            <Settings className="size-4 text-muted-foreground" />
            <span>Settings</span>
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <DropdownMenuItem
            onSelect={(e) => {
              e.preventDefault();
              setShowLogoutConfirm(true);
            }}
            onClick={() => setShowLogoutConfirm(true)}
            variant="destructive"
            className="gap-2.5 rounded-lg px-2.5 py-2 text-sm cursor-pointer"
          >
            <LogOut className="size-4" />
            <span>Sign out</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={showLogoutConfirm} onOpenChange={setShowLogoutConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sign Out</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to sign out of your account?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel><X aria-hidden="true" />Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={handleLogout}>
              <LogOut aria-hidden="true" />
              Sign out
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}













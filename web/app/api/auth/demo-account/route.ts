import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { invalidateAuthContextCache, requireAuthContext } from "@/lib/server/auth-context";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const updateDemoAccountSchema = z
  .object({
    email: z
      .string()
      .trim()
      .email("Please enter a valid email address.")
      .transform((v) => v.toLowerCase())
      .optional(),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(128, "Password must be 128 characters or fewer.")
      .optional(),
  })
  .refine((data) => Boolean(data.email || data.password), {
    message: "Provide a new email or password to update.",
  });

function getServiceRoleAdminClient() {
  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    return null;
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function resolveDemoAuthUser(
  supabaseAdmin: NonNullable<ReturnType<typeof getServiceRoleAdminClient>>
) {
  const configuredUserId = process.env.DEMO_ACCOUNT_USER_ID?.trim();
  const configuredEmail = process.env.DEMO_ACCOUNT_EMAIL?.trim().toLowerCase();

  if (!configuredUserId && !configuredEmail) {
    return { configured: false as const, user: null, configSource: null };
  }

  if (configuredUserId) {
    const { data, error } = await supabaseAdmin.auth.admin.getUserById(configuredUserId);
    if (error || !data?.user) {
      return { configured: true as const, user: null, configSource: "DEMO_ACCOUNT_USER_ID" as const };
    }
    return { configured: true as const, user: data.user, configSource: "DEMO_ACCOUNT_USER_ID" as const };
  }

  // Fallback lookup by DEMO_ACCOUNT_EMAIL (paginated safely)
  const targetEmail = configuredEmail!;
  let page = 1;
  const perPage = 100;
  while (page <= 10) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({
      page,
      perPage,
    });
    if (error || !data?.users?.length) break;
    const match = data.users.find((u) => u.email?.toLowerCase() === targetEmail);
    if (match) {
      return { configured: true as const, user: match, configSource: "DEMO_ACCOUNT_EMAIL" as const };
    }
    if (data.users.length < perPage) break;
    page += 1;
  }

  return { configured: true as const, user: null, configSource: "DEMO_ACCOUNT_EMAIL" as const };
}

const DEMO_CONTROL_ADMIN_EMAIL = "manibct1817@gmail.com";

function isAuthorizedDemoAdmin(user: { email?: string | null; isSuperAdmin?: boolean }): boolean {
  const email = (user.email || "").trim().toLowerCase();
  return email === DEMO_CONTROL_ADMIN_EMAIL || user.isSuperAdmin === true;
}

function assertSuperAdmin(user: { email?: string | null; isSuperAdmin?: boolean }) {
  if (!isAuthorizedDemoAdmin(user)) {
    throw new ApiError(
      403,
      "Only the main Super Admin account can manage demo account credentials.",
      "FORBIDDEN"
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    assertSuperAdmin(ctx.user);

    const supabaseAdmin = getServiceRoleAdminClient();
    if (!supabaseAdmin) {
      return NextResponse.json({
        success: true,
        data: {
          configured: false,
          serviceRoleReady: false,
          email: null,
          userId: null,
          name: null,
          lastUpdatedAt: null,
          configSource: null,
        },
      });
    }

    const { configured, user: demoUser, configSource } = await resolveDemoAuthUser(supabaseAdmin);

    if (!configured || !demoUser) {
      return NextResponse.json({
        success: true,
        data: {
          configured,
          serviceRoleReady: true,
          email: process.env.DEMO_ACCOUNT_EMAIL?.trim().toLowerCase() || null,
          userId: process.env.DEMO_ACCOUNT_USER_ID?.trim() || null,
          name: null,
          lastUpdatedAt: null,
          configSource,
          notFound: configured && !demoUser,
        },
      });
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: demoUser.id },
      select: { name: true, email: true, updatedAt: true, isSuperAdmin: true },
    });

    return NextResponse.json({
      success: true,
      data: {
        configured: true,
        serviceRoleReady: true,
        userId: demoUser.id,
        email: demoUser.email ?? dbUser?.email ?? null,
        name: dbUser?.name ?? (demoUser.user_metadata?.name as string | undefined) ?? "Demo Account",
        lastUpdatedAt: demoUser.updated_at ?? dbUser?.updatedAt?.toISOString() ?? null,
        configSource,
        notFound: false,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    assertSuperAdmin(ctx.user);

    const rawBody = await request.json().catch(() => ({}));
    const parsed = updateDemoAccountSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message || "Invalid request payload.";
      throw new ApiError(400, firstIssue, "VALIDATION_ERROR");
    }

    const { email: nextEmail, password: nextPassword } = parsed.data;

    const supabaseAdmin = getServiceRoleAdminClient();
    if (!supabaseAdmin) {
      throw new ApiError(
        503,
        "SUPABASE_SERVICE_ROLE_KEY is not configured on the server.",
        "SERVICE_ROLE_MISSING"
      );
    }

    const { configured, user: demoUser, configSource } = await resolveDemoAuthUser(supabaseAdmin);
    if (!configured) {
      throw new ApiError(
        400,
        "Demo account is not configured. Set DEMO_ACCOUNT_USER_ID or DEMO_ACCOUNT_EMAIL in .env.local.",
        "DEMO_NOT_CONFIGURED"
      );
    }
    if (!demoUser) {
      throw new ApiError(404, "Configured demo account was not found in Supabase Auth.", "NOT_FOUND");
    }

    // Prevent modifying the main Super Admin account through this endpoint
    if (demoUser.id === ctx.user.id) {
      throw new ApiError(400, "Cannot modify your own Super Admin account via Demo Account controls.");
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: demoUser.id },
      select: { id: true, email: true, isSuperAdmin: true },
    });

    if (dbUser?.isSuperAdmin) {
      throw new ApiError(400, "Target demo user cannot be a Super Admin account.");
    }

    const previousEmail = demoUser.email?.toLowerCase();
    const emailChanged = Boolean(nextEmail && nextEmail !== previousEmail);

    const updatePayload: {
      email?: string;
      email_confirm?: boolean;
      password?: string;
    } = {};

    if (emailChanged && nextEmail) {
      updatePayload.email = nextEmail;
      updatePayload.email_confirm = true;
    }
    if (nextPassword) {
      updatePayload.password = nextPassword;
    }

    if (Object.keys(updatePayload).length === 0) {
      return NextResponse.json({
        success: true,
        message: "No changes were needed.",
        data: {
          userId: demoUser.id,
          email: demoUser.email ?? null,
          lastUpdatedAt: demoUser.updated_at ?? null,
          configSource,
        },
      });
    }

    const { data: updatedAuth, error: updateError } =
      await supabaseAdmin.auth.admin.updateUserById(demoUser.id, updatePayload);

    if (updateError) {
      throw new ApiError(400, updateError.message || "Failed to update demo account credentials.");
    }

    if (emailChanged && nextEmail && dbUser) {
      await prisma.user.update({
        where: { id: dbUser.id },
        data: { email: nextEmail },
      });
      invalidateAuthContextCache(dbUser.id);
    }

    return NextResponse.json({
      success: true,
      message:
        emailChanged && nextPassword
          ? "Demo account email and password updated successfully."
          : emailChanged
          ? "Demo account email updated successfully."
          : "Demo account password updated successfully.",
      data: {
        userId: demoUser.id,
        email: updatedAuth.user?.email ?? nextEmail ?? demoUser.email ?? null,
        lastUpdatedAt: updatedAuth.user?.updated_at ?? new Date().toISOString(),
        configSource,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

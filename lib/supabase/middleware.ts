import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import type { Database } from "@/lib/supabase/database.types";
import { hasPublicSupabaseEnv } from "@/lib/supabase/env";
import { LOCALE_COOKIE, isAppLocale, defaultLocale, type AppLocale } from "@/i18n/config";
import { businessLanguageToLocale, localeFromAcceptLanguage } from "@/lib/locale";

export async function updateSession(request: NextRequest) {
  if (!hasPublicSupabaseEnv()) {
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => {
            supabaseResponse.cookies.set(name, value, options);
          });
          if (headers) {
            Object.entries(headers).forEach(([key, value]) => {
              supabaseResponse.headers.set(key, value);
            });
          }
        },
      },
    },
  );

  const pathname = request.nextUrl.pathname;
  let user = null;

  try {
    const { data } = await supabase.auth.getUser();
    user = data.user;
  } catch {
    user = null;
  }

  const staffRoute = pathname.startsWith("/host");
  const adminRoute = pathname.startsWith("/admin");
  const loginRoute = pathname === "/login";
  const signupRoute = pathname === "/signup";

  if (adminRoute) {
    const signedIn = Boolean(user && !user.is_anonymous);
    if (!signedIn) {
      return redirectWithSession(request, "/login", supabaseResponse);
    }
    const owner = user ? await isOwner(supabase, user.id) : false;
    if (!owner) {
      return redirectWithSession(request, "/host", supabaseResponse);
    }
  }

  if (staffRoute || loginRoute || signupRoute) {
    const signedIn = Boolean(user && !user.is_anonymous);
    const staff = signedIn && user ? await isStaff(supabase, user.id) : false;

    if (signupRoute && !signedIn) {
      return redirectWithSession(request, "/login", supabaseResponse);
    }

    if (signupRoute && staff) {
      return redirectWithSession(request, "/host", supabaseResponse);
    }

    if (staffRoute && !signedIn) {
      return redirectWithSession(request, "/login", supabaseResponse);
    }

    if (staffRoute && signedIn && !staff) {
      return redirectWithSession(request, "/signup", supabaseResponse);
    }

    if (loginRoute && signedIn && staff) {
      return redirectWithSession(request, "/host", supabaseResponse);
    }

    if (loginRoute && signedIn && !staff) {
      return redirectWithSession(request, "/signup", supabaseResponse);
    }
  }

  return applyLocaleCookie(request, supabaseResponse, supabase, pathname);
}

async function isOwner(
  supabase: ReturnType<typeof createServerClient<Database>>,
  userId: string,
) {
  const { data, error } = await supabase
    .from("members")
    .select("user_id")
    .eq("user_id", userId)
    .eq("role", "owner")
    .limit(1);

  if (error) return false;
  return (data?.length ?? 0) > 0;
}

async function isStaff(
  supabase: ReturnType<typeof createServerClient<Database>>,
  userId: string,
) {
  const { data, error } = await supabase
    .from("members")
    .select("user_id")
    .eq("user_id", userId)
    .limit(1);

  if (error) return false;
  return (data?.length ?? 0) > 0;
}

function redirectWithSession(
  request: NextRequest,
  pathname: string,
  supabaseResponse: NextResponse,
) {
  const url = request.nextUrl.clone();
  const [path, search] = pathname.split("?");
  url.pathname = path;
  url.search = search ? `?${search}` : "";
  const redirect = NextResponse.redirect(url);

  supabaseResponse.cookies.getAll().forEach((cookie) => {
    redirect.cookies.set(cookie);
  });

  for (const header of ["cache-control", "expires", "pragma"]) {
    const value = supabaseResponse.headers.get(header);
    if (value) redirect.headers.set(header, value);
  }

  return applyLocaleCookie(request, redirect, null, path);
}

async function applyLocaleCookie(
  request: NextRequest,
  response: NextResponse,
  supabase: ReturnType<typeof createServerClient<Database>> | null,
  pathname: string,
) {
  const existing = request.cookies.get(LOCALE_COOKIE)?.value;
  if (isAppLocale(existing)) return response;

  let locale: AppLocale = defaultLocale;
  const guest = pathname.match(/^\/q\/([^/]+)/);

  if (guest && supabase) {
    const { data } = await supabase
      .from("businesses")
      .select("language")
      .eq("slug", guest[1])
      .maybeSingle();
    locale = businessLanguageToLocale(data?.language);
  } else if (pathname.startsWith("/r/")) {
    locale = localeFromAcceptLanguage(request.headers.get("accept-language"));
  } else if (
    pathname === "/" ||
    pathname.startsWith("/host") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/signup") ||
    pathname.startsWith("/invite")
  ) {
    locale = localeFromAcceptLanguage(request.headers.get("accept-language"));
  }

  response.cookies.set(LOCALE_COOKIE, locale, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });

  return response;
}

import { NextResponse } from "next/server";
import { createUserClient, receiptObjectPath } from "@/lib/supabase";

export async function POST(request: Request) {
  const authHeader = request.headers.get("authorization") ?? "";
  const accessToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!accessToken) {
    return NextResponse.json({ error: "Sign in as admin to view a receipt." }, { status: 401 });
  }

  const userClient = createUserClient(accessToken);
  const { data: authData, error: authError } = await userClient.auth.getUser();
  if (authError || !authData.user) {
    return NextResponse.json({ error: "Sign in as admin to view a receipt." }, { status: 401 });
  }

  const { data: profile } = await userClient
    .from("tarot_profiles")
    .select("role")
    .eq("id", authData.user.id)
    .maybeSingle();
  if (profile?.role !== "admin") {
    return NextResponse.json({ error: "Only an admin can view a receipt." }, { status: 403 });
  }

  const body = (await request.json()) as { receiptUrl?: string };
  const path = body.receiptUrl ? receiptObjectPath(body.receiptUrl) : null;
  if (!path) {
    return NextResponse.json({ error: "Receipt not found." }, { status: 404 });
  }

  const { data, error } = await userClient.storage.from("tarot-receipts").createSignedUrl(path, 60 * 10);
  if (error || !data?.signedUrl) {
    return NextResponse.json({ error: "Receipt not found." }, { status: 404 });
  }

  return NextResponse.json({ url: data.signedUrl });
}

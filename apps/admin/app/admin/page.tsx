import { redirect } from "next/navigation";

export default function AdminRedirect() {
  redirect(process.env.BACKOFFICE_WEB_ORIGIN ?? "http://localhost:3002");
}

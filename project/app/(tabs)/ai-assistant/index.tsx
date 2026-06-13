import { Redirect } from "expo-router";

/** AI Assistant merged into patient page — redirect legacy route. */
export default function AiAssistantRedirect() {
  return <Redirect href="/patients" />;
}

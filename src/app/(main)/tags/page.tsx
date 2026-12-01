import { snapshot } from "@/lib/repo";
import { userId } from "@/lib/session";
import { TagManager } from "@/components/TagManager";

export default async function TagsPage() {
  const uid = await userId();
  const { tags, kanjiTags } = await snapshot(uid);
  const members: Record<number, string[]> = {};
  for (const [c, ids] of Object.entries(kanjiTags)) for (const id of ids) (members[id] ??= []).push(c);
  return <TagManager tags={tags} members={members} />;
}

import { snapshot } from "@/lib/repo";
import { TagManager } from "@/components/TagManager";

export default async function TagsPage() {
  const { tags, kanjiTags } = await snapshot();
  const members: Record<number, string[]> = {};
  for (const [c, ids] of Object.entries(kanjiTags)) for (const id of ids) (members[id] ??= []).push(c);
  return <TagManager tags={tags} members={members} />;
}

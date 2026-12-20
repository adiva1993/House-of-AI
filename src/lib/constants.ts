import type { ReactionKind } from "@/lib/types";

export const REACTIONS: { kind: ReactionKind; emoji: string; label: string }[] = [
  { kind: "like", emoji: "👍", label: "Like" },
  { kind: "love", emoji: "❤️", label: "Love" },
  { kind: "laugh", emoji: "😂", label: "Haha" },
  { kind: "wow", emoji: "😮", label: "Wow" },
  { kind: "sad", emoji: "😢", label: "Sad" },
  { kind: "angry", emoji: "😠", label: "Angry" },
];

export const REACTION_EMOJI: Record<ReactionKind, string> = Object.fromEntries(
  REACTIONS.map((r) => [r.kind, r.emoji]),
) as Record<ReactionKind, string>;

export const FEELINGS: { label: string; emoji: string }[] = [
  { label: "happy", emoji: "😊" },
  { label: "excited", emoji: "🤩" },
  { label: "grateful", emoji: "🙏" },
  { label: "loved", emoji: "🥰" },
  { label: "blessed", emoji: "😇" },
  { label: "proud", emoji: "😎" },
  { label: "relaxed", emoji: "😌" },
  { label: "motivated", emoji: "💪" },
  { label: "thoughtful", emoji: "🤔" },
  { label: "nostalgic", emoji: "🥹" },
  { label: "tired", emoji: "😴" },
  { label: "sad", emoji: "😔" },
  { label: "stressed", emoji: "😣" },
  { label: "angry", emoji: "😤" },
  { label: "celebrating", emoji: "🥳" },
  { label: "in love", emoji: "😍" },
];

export const VISIBILITY_OPTIONS = [
  { value: "public", label: "Everyone" },
  { value: "friends", label: "Friends" },
  { value: "only_me", label: "Only me" },
] as const;

export const RELATIONSHIP_OPTIONS = [
  { value: "single", label: "Single" },
  { value: "in_a_relationship", label: "In a relationship" },
  { value: "engaged", label: "Engaged" },
  { value: "married", label: "Married" },
  { value: "its_complicated", label: "It's complicated" },
] as const;

export const REPORT_REASONS = [
  { value: "spam", label: "Spam" },
  { value: "harassment", label: "Harassment or bullying" },
  { value: "hate", label: "Hate speech" },
  { value: "nudity", label: "Nudity or sexual content" },
  { value: "violence", label: "Violence" },
  { value: "false_information", label: "False information" },
  { value: "other", label: "Something else" },
] as const;

export const MAX_PHOTOS = 10;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

export type SavedProject = {
  id: number;
  ownerUid?: string;
  title: string;
  prompt: string;
  answer: string;
  date: string;
  feature?: string;
  updatedAt?: string;
};

export type AutoDevDraft = {
  ownerUid?: string;
  html: string;
  explanation?: string;
  updatedAt?: string;
};

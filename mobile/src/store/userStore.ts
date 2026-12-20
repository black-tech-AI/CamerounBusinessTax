export type UserProfile = {
  id?: string;
  name?: string;
  phone?: string;
};

export const userStore = {
  profile: null as UserProfile | null,
};

export default userStore;

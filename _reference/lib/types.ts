export type Category = "Sekolah" | "SNBT" | "Proyek";
export type TaskStatus = "todo" | "progress" | "done";

export interface Task {
  id: string;
  title: string;
  category: Category;
  deadline: string; // datetime-local, mis. 2026-12-05T14:00
  description: string;
  status: TaskStatus;
}

export interface DayLog {
  workout: boolean;
  snbt: boolean;
  rest?: boolean;
}

export interface Transaction {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number;
  type: "in" | "out";
  category: string;
  note: string;
}

export interface Routine {
  id: string;
  time: string; // HH:MM
  title: string;
  days: number[]; // 0 = Minggu ... 6 = Sabtu
}

export interface Goal {
  id: string;
  title: string;
  note: string;
  progress: number; // 0-100
}

export interface WorkoutProgram {
  id: string;
  name: string;
  target: string;
}

export interface WorkoutEntry {
  id: string;
  date: string;
  program: string;
  exercise: string;
  sets: number;
  reps: number;
  weight: number;
}

export interface CalendarEvent {
  id: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:MM
  title: string;
  note?: string;
}

export interface StudySession {
  id: string;
  date: string; // YYYY-MM-DD
  minutes: number;
  subject: string;
  note?: string;
}

export interface TryoutScore {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  score: number;
  target: number;
  note?: string;
}

export type NoteTag = "Ide" | "Materi" | "Refleksi" | "Umum";

export interface QuickNote {
  id: string;
  title: string;
  content: string;
  tag: NoteTag;
  pinned?: boolean;
  createdAt: string; // ISO
}

export interface WeeklyReflection {
  week: string; // YYYY-Wxx
  wins: string;
  blockers: string;
  nextFocus: string;
  updatedAt: string;
}

export interface SocialPrivacy {
  username: string;
  statusText: string;
  shareStats: boolean;
  shareWorkout: boolean;
  shareSnbt: boolean;
  shareTasks: boolean;
}

export interface FriendProfile {
  id: string;
  username: string;
  displayName: string;
  statusText: string;
  status: "accepted" | "pending";
  shareStats: boolean;
  shareWorkout: boolean;
  shareSnbt: boolean;
  shareTasks: boolean;
  stats: {
    streak: number;
    monthlyWorkouts: number;
    monthlySnbtDays: number;
    monthlyStudyMinutes: number;
    tasksDone: number;
    latestTryout?: number;
  };
}

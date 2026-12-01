import { db } from "./db";
import { startOfDay } from "./tasks";
import type { Badges } from "@/components/Sidebar";

export async function badgesFor(userId: string): Promise<Badges> {
  const [lateTasks, unreadNotifs] = await Promise.all([
    db.task.count({ where: { assigneeId: userId, status: { not: "FAIT" }, dueDate: { lt: startOfDay() } } }),
    db.notification.count({ where: { userId, readAt: null } }),
  ]);
  return { lateTasks, unreadNotifs };
}

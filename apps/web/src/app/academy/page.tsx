import type { Metadata } from "next";
import { Badge, Callout } from "@atlas/ui";
import { getList } from "@/components/content";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { CourseGrid } from "./CourseGrid";

export const metadata: Metadata = { title: "Learning academy", description: "Twenty-four short courses on public services in six tracks, each with a worked example, an activity and five questions." };
export default async function Page() {
  const list = await getList("learning_courses");
  const lessons = list.items.reduce((a, c: any) => a + (c.lessons ?? 0), 0), questions = list.items.reduce((a, c: any) => a + (c.questions ?? 0), 0);
  return (
    <div className="space-y-5">
      <PageHeader title="Learning academy" crumbs={crumbsFor("/academy")} badges={<><Badge>{list.count} courses</Badge><Badge>{lessons} lessons</Badge><Badge>{questions} quiz questions</Badge><Badge tone="positive">No account needed</Badge></>}
        description="Short courses for students, staff and curious residents. Read three lessons, try the activity and check yourself with five questions." />
      <Callout title="Where progress is kept">In this browser. If you sign in, it is also saved to your account so you can continue on another device. Courses are for self-study. They are not accredited and give no credential.</Callout>
      <CourseGrid courses={list.items as any} />
    </div>
  );
}

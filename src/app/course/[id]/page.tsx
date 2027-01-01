import type { Metadata } from 'next';
import { StudentCourse } from './student';

export const metadata: Metadata = { title: 'Course', robots: { index: false, follow: false } };

export default async function CoursePage({ params }: PageProps<'/course/[id]'>) {
  const { id } = await params;
  return <StudentCourse id={id} />;
}

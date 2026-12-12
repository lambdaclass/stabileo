import type * as CourseRoute from './course-route';

export type Course = typeof CourseRoute;

let loading: Promise<Course> | null = null;
let loaded = false;

export function loadCourse(): Promise<Course> {
  loading ??= import('./course-route').then(
    (course) => { loaded = true; return course; },
    (e: unknown) => { loading = null; throw e; },
  );
  return loading;
}

export function courseLoaded(): boolean {
  return loaded;
}

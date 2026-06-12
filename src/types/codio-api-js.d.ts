declare module 'codio-api-js' {
  interface AssignmentInfo {
    id?: string;
    name?: string;
  }
  interface ModuleInfo {
    id?: string;
    name?: string;
    assignments?: AssignmentInfo[];
  }
  interface CourseInfo {
    modules?: ModuleInfo[];
  }
  interface CreateCourseOpts {
    name: string;
    start: string;
    timezone: string;
  }
  interface CreateAssignmentOpts {
    moduleId: string;
    settings: { name: string };
  }
  interface PublishOpts {
    changelog?: string;
    stack?: string;
  }

  const codio: {
    v1: {
      setDomain(domain: string): void;
      auth(clientId: string, clientSecret: string): Promise<void>;
      course: {
        info(courseId: string): Promise<CourseInfo>;
        downloadSourceExport(courseId: string, zipPath: string): Promise<void>;
        createCourse(opts: CreateCourseOpts): Promise<string>;
        createModule(courseId: string, name: string): Promise<string>;
      };
      assignment: {
        createAssignment(courseId: string, opts: CreateAssignmentOpts): Promise<string>;
        publish(courseId: string, assignmentId: string, contentPath: string, opts: PublishOpts): Promise<void>;
        publishArchive(courseId: string, assignmentId: string, zipPath: string, opts: PublishOpts): Promise<void>;
      };
    };
  };
  export default codio;
}

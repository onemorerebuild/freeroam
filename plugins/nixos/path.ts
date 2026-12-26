// Where something is in the file, as a JSON pointer: "/projects/work/tools". Roam itself is "".

export const part = (name: string): string =>
  `/${name.replaceAll("~", "~0").replaceAll("/", "~1")}`;

export const projectOf = (path: string): string => /^(?:\/projects\/[^/]+)*/.exec(path)![0];

export const parentOf = (project: string): string =>
  project.slice(0, project.lastIndexOf("/projects/"));

const readable = (path: string): string => path.replaceAll("~1", "/").replaceAll("~0", "~");

export const nameOf = (path: string): string => readable(path.slice(path.lastIndexOf("/") + 1));

/** For a person: "work tools". */
export function describe(path: string): string {
  const project = projectOf(path);
  const names = project.split("/projects/").slice(1).join("/");
  return readable(`${names} ${path.slice(project.length + 1)}`.trim());
}

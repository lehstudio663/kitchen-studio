// `?inline` is the bundler's instruction to hand back the file as a data URL. TypeScript needs the shape.
declare module '*.woff2?inline' {
  const url: string;
  export default url;
}

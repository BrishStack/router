// For `tsc`, which cannot read these files.
declare module '*.vue' {
  import type { Component } from 'vue';
  const file: Component;
  export default file;
}

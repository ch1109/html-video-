/** 有自己主画面的几种看法。没列出来的，用普通的图片或播放器就够判断。 */
import * as layout from "./layout.js";
import * as join from "./join.js";
import * as grade from "./grade.js";
import * as camera from "./camera.js";
import * as cut from "./cut.js";
import * as sound from "./sound.js";
import * as story from "./story.js";
import * as interact from "./interact.js";
import * as template from "./template.js";

export const VIEWS = {
  T02: layout,
  T04: join,
  T05: grade,
  T06: camera,
  T07: cut,
  T09: sound,
  T10: story,
  T11: interact,
  T12: template,
};

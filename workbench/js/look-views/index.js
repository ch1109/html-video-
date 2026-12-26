/** 有自己主画面的几种看法。没列出来的，用普通的图片或播放器就够判断。 */
import * as camera from "./camera.js";
import * as cut from "./cut.js";
import * as join from "./join.js";
import * as sound from "./sound.js";
import * as story from "./story.js";

export const VIEWS = { T04: join, T06: camera, T07: cut, T09: sound, T10: story };

(function(Scratch) {
  'use strict';

  const scripts = [
    "https://cdn.jsdelivr.net/npm/@mediapipe/holistic/holistic.js",
    "https://cdn.jsdelivr.net/npm/@mediapipe/camera_utils/camera_utils.js"
  ];

  scripts.forEach(src => {
    const script = document.createElement('script');
    script.src = src;
    script.async = false;
    document.head.appendChild(script);
  });

  class VisionCenter {
    constructor() {
      this.results = {};
      this.lastPositions = {}; 
      this.smoothingFactor = 0.3;
      this.init();
    }

    async init() {
      const wait = () => (window.Holistic && window.Camera) ? true : new Promise(r => setTimeout(() => r(wait()), 100));
      await wait();
      const video = document.createElement('video');
      video.style.display = 'none';
      document.body.appendChild(video);
      const holistic = new Holistic({locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/holistic/${file}`});
      holistic.setOptions({ modelComplexity: 1, smoothLandmarks: true, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
      holistic.onResults((results) => { this.results = results; });
      const camera = new Camera(video, {
        onFrame: async () => { await holistic.send({image: video}); },
        width: 640, height: 480
      });
      camera.start();
    }

    getInfo() {
      return {
        id: 'visionCenter',
        name: 'Full Body Vision',
        color1: '#4C97FF',
        blocks: [
          // --- COMMANDS ---
          {
            opcode: 'goToRanked',
            blockType: Scratch.BlockType.COMMAND,
            text: 'go to [RANK] [ORDER] part',
            arguments: {
              RANK: { type: Scratch.ArgumentType.NUMBER, defaultValue: 1 },
              ORDER: { type: Scratch.ArgumentType.STRING, menu: 'ORDER_MENU', defaultValue: 'farthest' }
            }
          },
          {
            opcode: 'goToPart',
            blockType: Scratch.BlockType.COMMAND,
            text: 'go to [PART]',
            arguments: {
              PART: { type: Scratch.ArgumentType.STRING, menu: 'PARTS_MENU', defaultValue: 'head' }
            }
          },
          // --- REPORTERS (PILLS) ---
          {
            opcode: 'getRankedPartName',
            blockType: Scratch.BlockType.REPORTER,
            text: '[RANK] [ORDER] part name',
            arguments: {
              RANK: { type: Scratch.ArgumentType.NUMBER, defaultValue: 1 },
              ORDER: { type: Scratch.ArgumentType.STRING, menu: 'ORDER_MENU', defaultValue: 'farthest' }
            }
          },
          {
            opcode: 'getPartPos',
            blockType: Scratch.BlockType.REPORTER,
            text: '[PART] [AXIS]',
            arguments: {
              PART: { type: Scratch.ArgumentType.STRING, menu: 'PARTS_MENU', defaultValue: 'head' },
              AXIS: { type: Scratch.ArgumentType.STRING, menu: 'AXIS_MENU', defaultValue: 'x' }
            }
          },
          {
            opcode: 'getPartSize',
            blockType: Scratch.BlockType.REPORTER,
            text: '[PART] size',
            arguments: { PART: { type: Scratch.ArgumentType.STRING, menu: 'PARTS_MENU', defaultValue: 'head' } }
          },
          {
            opcode: 'getPartTilt',
            blockType: Scratch.BlockType.REPORTER,
            text: '[PART] tilt',
            arguments: { PART: { type: Scratch.ArgumentType.STRING, menu: 'PARTS_MENU', defaultValue: 'head' } }
          }
        ],
        menus: {
          ORDER_MENU: { acceptReporters: true, items: ['farthest', 'closest'] },
          PARTS_MENU: { 
            acceptReporters: true, 
            items: ['hand left', 'hand right', 'head', 'torso', 'left shoulder', 'right shoulder', 'left elbow', 'right elbow', 'left torso', 'right torso'] 
          },
          AXIS_MENU: { acceptReporters: true, items: ['x', 'y', 'z'] }
        }
      };
    }

    _getPartData(name) {
      const p = this.results.poseLandmarks;
      if (!p) return this.lastPositions[name] || null;
      const lh = this.results.leftHandLandmarks;
      const rh = this.results.rightHandLandmarks;
      let rawData = null;

      switch(name) {
        case 'head': rawData = p[0]; break;
        case 'hand left': rawData = lh ? lh[8] : p[15]; break;
        case 'hand right': rawData = rh ? rh[8] : p[16]; break;
        case 'left shoulder': rawData = p[11]; break;
        case 'right shoulder': rawData = p[12]; break;
        case 'left elbow': rawData = p[13]; break;
        case 'right elbow': rawData = p[14]; break;
        case 'left torso': rawData = p[23]; break;
        case 'right torso': rawData = p[24]; break;
        case 'torso': rawData = { x: (p[11].x + p[12].x) / 2, y: (p[11].y + p[12].y) / 2, z: (p[11].z + p[12].z) / 2 }; break;
      }

      if (!rawData) return this.lastPositions[name] || null;
      
      if (!this.lastPositions[name]) { this.lastPositions[name] = rawData; return rawData; }
      const prev = this.lastPositions[name];
      const smoothed = {
        x: prev.x + (rawData.x - prev.x) * this.smoothingFactor,
        y: prev.y + (rawData.y - prev.y) * this.smoothingFactor,
        z: prev.z + (rawData.z - prev.z) * this.smoothingFactor
      };
      this.lastPositions[name] = smoothed;
      return smoothed;
    }

    getRankedPartName({RANK, ORDER}) {
      const partNames = ['hand left', 'hand right', 'head', 'torso', 'left shoulder', 'right shoulder', 'left elbow', 'right elbow', 'left torso', 'right torso'];
      let list = [];
      partNames.forEach(name => {
        const data = this._getPartData(name);
        if (data) list.push({ name, z: data.z });
      });
      if (list.length === 0) return "None";
      list.sort((a, b) => a.z - b.z);
      if (ORDER === 'farthest') list.reverse();
      const idx = Math.max(1, Math.round(RANK)) - 1;
      return list[idx] ? list[idx].name : "None";
    }

    goToPart({PART}, util) {
      const data = this._getPartData(PART);
      if (data) util.target.setXY((0.5 - data.x) * 480, (0.5 - data.y) * 360);
    }

    goToRanked({RANK, ORDER}, util) {
      const partNames = ['hand left', 'hand right', 'head', 'torso', 'left shoulder', 'right shoulder', 'left elbow', 'right elbow', 'left torso', 'right torso'];
      let list = [];
      partNames.forEach(name => {
        const data = this._getPartData(name);
        if (data) list.push({ z: data.z, x: data.x, y: data.y });
      });
      if (list.length === 0) return;
      list.sort((a, b) => a.z - b.z);
      if (ORDER === 'farthest') list.reverse();
      const idx = Math.max(1, Math.round(RANK)) - 1;
      const target = list[idx] || list[list.length - 1];
      util.target.setXY((0.5 - target.x) * 480, (0.5 - target.y) * 360);
    }

    getPartPos({PART, AXIS}) {
      const data = this._getPartData(PART);
      if (!data) return 0;
      if (AXIS === 'x') return (0.5 - data.x) * 480;
      if (AXIS === 'y') return (0.5 - data.y) * 360;
      return data.z * -100;
    }

    getPartSize({PART}) {
      const p = this.results.poseLandmarks;
      if (!p) return 0;
      let dist = 0;
      if (PART.includes('hand')) {
        const hand = PART.includes('left') ? this.results.leftHandLandmarks : this.results.rightHandLandmarks;
        if (hand) dist = Math.hypot(hand[0].x - hand[9].x, hand[0].y - hand[9].y);
      } else if (PART === 'head') {
        dist = Math.hypot(p[2].x - p[5].x, p[2].y - p[5].y);
      } else {
        dist = Math.hypot(p[11].x - p[12].x, p[11].y - p[12].y);
      }
      return Math.round(dist * 500);
    }

    getPartTilt({PART}) {
      const p = this.results.poseLandmarks;
      if (!p) return 0;
      let p1, p2;
      if (PART.includes('hand')) {
        const hand = PART.includes('left') ? this.results.leftHandLandmarks : this.results.rightHandLandmarks;
        if (!hand) return 0;
        p1 = hand[0]; p2 = hand[9];
      } else if (PART === 'head') {
        p1 = p[2]; p2 = p[5];
      } else if (PART.includes('elbow')) {
        p1 = p[PART.includes('left') ? 11 : 12]; p2 = p[PART.includes('left') ? 13 : 14];
      } else {
        p1 = p[11]; p2 = p[12];
      }
      return Math.round(Math.atan2(p2.y - p1.y, p2.x - p1.x) * (180 / Math.PI));
    }
  }

  Scratch.extensions.register(new VisionCenter());
})(Scratch);

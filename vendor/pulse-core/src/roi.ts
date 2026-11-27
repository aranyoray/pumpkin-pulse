import type { RoiMode, SampledFrame } from './types';
import { clamp, mean } from './dsp/math';

const LOADER_URL = '/mediapipe-loader.js';
const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm';
const HAND_MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const FACE_MODEL = 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';

interface Point {
  x: number;
  y: number;
}

interface Polygon {
  points: Point[];
  fallback: boolean;
}

interface HandResult {
  landmarks?: Point[][];
}

interface FaceDetection {
  boundingBox?: { originX: number; originY: number; width: number; height: number };
}

interface FaceResult {
  detections?: FaceDetection[];
}

interface Detector<T> {
  detectForVideo(video: HTMLVideoElement, timestampMs: number): T;
  close(): void;
}

interface VisionModule {
  FilesetResolver: { forVisionTasks(path: string): Promise<unknown> };
  HandLandmarker?: { createFromOptions(fileset: unknown, options: unknown): Promise<Detector<HandResult>> };
  FaceDetector?: { createFromOptions(fileset: unknown, options: unknown): Promise<Detector<FaceResult>> };
}

interface VisionWindow extends Window {
  __seanceVision?: VisionModule;
  __seanceVisionPromise?: Promise<VisionModule>;
}

/** Load the unbundled browser module from public/mediapipe-loader.js. */
function loadVision(): Promise<VisionModule> {
  const scope = window as VisionWindow;
  if (scope.__seanceVision) return Promise.resolve(scope.__seanceVision);
  if (!scope.__seanceVisionPromise) {
    scope.__seanceVisionPromise = new Promise<VisionModule>((resolve, reject) => {
      const script = document.createElement('script');
      script.type = 'module';
      script.src = LOADER_URL;
      script.onload = () => {
        if (scope.__seanceVision) {
          resolve(scope.__seanceVision);
        } else {
          scope.__seanceVisionPromise = undefined;
          reject(new Error('MediaPipe loader did not initialise.'));
        }
      };
      script.onerror = () => {
        scope.__seanceVisionPromise = undefined;
        reject(new Error('MediaPipe loader script failed.'));
      };
      document.head.appendChild(script);
    });
  }
  return scope.__seanceVisionPromise;
}

const pointInPolygon = (x: number, y: number, polygon: readonly Point[]): boolean => {
  let inside = false;
  for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index, index += 1) {
    const a = polygon[index];
    const b = polygon[previous];
    const intersects = (a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y + 1e-12) + a.x;
    if (intersects) inside = !inside;
  }
  return inside;
};

const rectangle = (x: number, y: number, width: number, height: number): Point[] => [
  { x, y },
  { x: x + width, y },
  { x: x + width, y: y + height },
  { x, y: y + height },
];

const inset = (points: Point[], fraction: number): Point[] => {
  const cx = mean(points.map((point) => point.x));
  const cy = mean(points.map((point) => point.y));
  return points.map((point) => ({
    x: cx + (point.x - cx) * fraction,
    y: cy + (point.y - cy) * fraction,
  }));
};

export class RoiSampler {
  private readonly canvas = document.createElement('canvas');
  private readonly context: CanvasRenderingContext2D | null;
  private hand?: Detector<HandResult>;
  private face?: Detector<FaceResult>;
  private initialised = false;
  private failed = false;

  constructor(
    private readonly video: HTMLVideoElement,
    private readonly mode: RoiMode,
  ) {
    this.canvas.width = 160;
    this.canvas.height = 120;
    this.context = this.canvas.getContext('2d', { willReadFrequently: true });
  }

  async init(): Promise<string[]> {
    if (this.initialised) return [];
    this.initialised = true;
    const messages: string[] = [];
    try {
      const vision = await loadVision();
      const fileset = await vision.FilesetResolver.forVisionTasks(WASM_URL);
      const jobs: Promise<void>[] = [];
      if (this.mode !== 'face' && vision.HandLandmarker) {
        const handOptions = {
          baseOptions: { modelAssetPath: HAND_MODEL, delegate: 'GPU' },
          runningMode: 'VIDEO',
          numHands: 1,
        };
        jobs.push(
          vision.HandLandmarker.createFromOptions(fileset, handOptions)
            .catch(() => vision.HandLandmarker!.createFromOptions(fileset, {
              ...handOptions,
              baseOptions: { ...handOptions.baseOptions, delegate: 'CPU' },
            }))
            .then((detector) => {
              this.hand = detector;
            }),
        );
      }
      if (this.mode !== 'palm' && vision.FaceDetector) {
        const faceOptions = {
          baseOptions: { modelAssetPath: FACE_MODEL, delegate: 'GPU' },
          runningMode: 'VIDEO',
          minDetectionSuppressionThreshold: 0.3,
          minSuppressionThreshold: 0.3,
        };
        jobs.push(
          vision.FaceDetector.createFromOptions(fileset, faceOptions)
            .catch(() => vision.FaceDetector!.createFromOptions(fileset, {
              ...faceOptions,
              baseOptions: { ...faceOptions.baseOptions, delegate: 'CPU' },
            }))
            .then((detector) => {
              this.face = detector;
            }),
        );
      }
      const results = await Promise.allSettled(jobs);
      if (results.some((result) => result.status === 'rejected')) {
        messages.push('A camera detector could not load; using the centre fallback.');
      }
    } catch {
      this.failed = true;
      messages.push('MediaPipe could not load; using the centre fallback.');
    }
    return messages;
  }

  private palmPolygons(timestampMs: number): Polygon[] {
    if (!this.hand) return [];
    try {
      const result = this.hand.detectForVideo(this.video, timestampMs);
      const landmarks = result.landmarks?.[0];
      if (!landmarks) return [];
      const indices = [0, 1, 5, 9, 13, 17];
      const points = indices.map((index) => landmarks[index]).filter(Boolean);
      return points.length >= 3 ? [{ points: inset(points, 0.85), fallback: false }] : [];
    } catch {
      return [];
    }
  }

  private facePolygons(timestampMs: number): Polygon[] {
    if (!this.face) return [];
    try {
      const result = this.face.detectForVideo(this.video, timestampMs);
      const box = result.detections?.[0]?.boundingBox;
      if (!box || box.width <= 0 || box.height <= 0) return [];
      const x = box.originX / this.video.videoWidth;
      const y = box.originY / this.video.videoHeight;
      const width = box.width / this.video.videoWidth;
      const height = box.height / this.video.videoHeight;
      return [
        { points: rectangle(x + width * 0.2, y + height * 0.04, width * 0.6, height * 0.24), fallback: false },
        { points: rectangle(x + width * 0.1, y + height * 0.5, width * 0.3, height * 0.25), fallback: false },
        { points: rectangle(x + width * 0.6, y + height * 0.5, width * 0.3, height * 0.25), fallback: false },
      ];
    } catch {
      return [];
    }
  }

  private polygons(timestampMs: number): Polygon[] {
    if (this.mode === 'palm') return this.palmPolygons(timestampMs);
    if (this.mode === 'face') return this.facePolygons(timestampMs);
    const palm = this.palmPolygons(timestampMs);
    return palm.length > 0 ? palm : this.facePolygons(timestampMs);
  }

  sample(timestampMs: number): SampledFrame | null {
    if (!this.context || this.video.readyState < 2 || this.video.videoWidth === 0) return null;
    const width = this.canvas.width;
    const height = this.canvas.height;
    try {
      this.context.drawImage(this.video, 0, 0, width, height);
      const image = this.context.getImageData(0, 0, width, height).data;
      const detected = this.polygons(timestampMs);
      const polygons: Polygon[] = detected.length > 0
        ? detected
        : [{ points: rectangle(0.3, 0.2, 0.4, 0.55), fallback: true }];

      let skinCount = 0;
      let roiCount = 0;
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let sumX = 0;
      let sumY = 0;
      let allCount = 0;
      let allR = 0;
      let allG = 0;
      let allB = 0;
      let allX = 0;
      let allY = 0;

      for (let py = 0; py < height; py += 1) {
        for (let px = 0; px < width; px += 1) {
          const x = (px + 0.5) / width;
          const y = (py + 0.5) / height;
          if (!polygons.some((polygon) => pointInPolygon(x, y, polygon.points))) continue;
          const offset = (py * width + px) * 4;
          const r = image[offset];
          const g = image[offset + 1];
          const b = image[offset + 2];
          roiCount += 1;
          allR += r;
          allG += g;
          allB += b;
          allX += x;
          allY += y;
          allCount += 1;
          const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
          const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
          if (cb < 77 || cb > 127 || cr < 133 || cr > 173) continue;
          skinCount += 1;
          sumR += r;
          sumG += g;
          sumB += b;
          sumX += x;
          sumY += y;
        }
      }

      if (allCount === 0) return null;
      const useSkin = skinCount >= 8;
      const count = useSkin ? skinCount : allCount;
      const red = (useSkin ? sumR : allR) / count / 255;
      const green = (useSkin ? sumG : allG) / count / 255;
      const blue = (useSkin ? sumB : allB) / count / 255;
      return {
        t: timestampMs / 1000,
        r: red,
        g: green,
        b: blue,
        brightness: 0.299 * red + 0.587 * green + 0.114 * blue,
        skinFraction: useSkin ? skinCount / roiCount : 0,
        cx: (useSkin ? sumX : allX) / count,
        cy: (useSkin ? sumY : allY) / count,
        fallback: polygons.some((polygon) => polygon.fallback) || this.failed,
        roi: polygons.map((polygon) => polygon.points),
      };
    } catch {
      return null;
    }
  }

  close(): void {
    this.hand?.close();
    this.face?.close();
  }
}

export const isFallbackOnly = (mode: RoiMode, sample: SampledFrame): boolean =>
  sample.fallback || (mode === 'auto' && sample.skinFraction <= 0);

export { clamp };

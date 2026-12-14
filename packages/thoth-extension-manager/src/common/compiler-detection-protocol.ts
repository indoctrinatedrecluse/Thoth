import { ThothCompilerProbe } from './extension-types';

export const COMPILER_DETECTION_PATH = '/services/thoth-compiler-detection';
export const CompilerDetectionService = Symbol('CompilerDetectionService');

export interface DetectedCompiler {
    readonly probeId: string;
    readonly name: string;
    readonly executablePath: string;
    readonly version: string;
    readonly source: 'PATH' | 'ENV';
    readonly detectedAt: string;
}

export interface CompilerDetectionService {
    registerProbe(probe: ThothCompilerProbe): Promise<void>;
    scanCompilers(extraProbes?: ThothCompilerProbe[]): Promise<DetectedCompiler[]>;
    getDetectedCompilers(): Promise<DetectedCompiler[]>;
}

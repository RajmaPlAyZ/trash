/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Avaris Labs. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { EventEmitter } from 'events';
import { IPty, spawn } from 'node-pty';
import { Emitter, Event } from '../../../base/common/event.js';
import { IProcessDataEvent, IProcessProperty, IProcessPropertyMap, IProcessReadyEvent, ITerminalChildProcess, ITerminalLaunchError, ITerminalLaunchResult, ProcessPropertyType } from '../common/terminal.js';
import { getWindowsBuildNumber } from './terminalEnvironment.js';

export class TerminalProcess extends EventEmitter implements ITerminalChildProcess {
	private _ptyProcess: IPty | undefined;
	private _ptyProcessHelper: { useConpty?: boolean } | undefined;
	private _id: number = 0;
	private _shouldPersist: boolean = false;
	private _pid: number = -1;
	private _cwd: string = '';
	private _currentTitle: string = '';
	private _shellType: string = '';
	private _hasChildProcesses: boolean = false;
	private _shellLaunchConfig: any = {};

	// Event emitters for the interface
	private readonly _onProcessData = new Emitter<IProcessDataEvent | string>();
	private readonly _onProcessReady = new Emitter<IProcessReadyEvent>();
	private readonly _onProcessExit = new Emitter<number | undefined>();
	private readonly _onDidChangeProperty = new Emitter<IProcessProperty<any>>();

	// Interface properties
	get id(): number { return this._id; }
	get shouldPersist(): boolean { return this._shouldPersist; }
	get onProcessData(): Event<IProcessDataEvent | string> { return this._onProcessData.event; }
	get onProcessReady(): Event<IProcessReadyEvent> { return this._onProcessReady.event; }
	get onProcessExit(): Event<number | undefined> { return this._onProcessExit.event; }
	get onDidChangeProperty(): Event<IProcessProperty<any>> { return this._onDidChangeProperty.event; }

	// Additional properties needed by ptyService
	get shellLaunchConfig() { return this._shellLaunchConfig; }
	get currentTitle() { return this._currentTitle; }
	get hasChildProcesses() { return this._hasChildProcesses; }

	constructor(
		shellLaunchConfig: any,
		cwd: string,
		cols: number,
		rows: number,
		env: any,
		executableEnv: any,
		options: any,
		logService: any,
		productService: any
	) {
		super();
		this._shellLaunchConfig = shellLaunchConfig;
		this._cwd = cwd;
	}

	async start(): Promise<ITerminalLaunchError | ITerminalLaunchResult | undefined> {
		try {
			this._ptyProcess = spawn(this._shellLaunchConfig.executable || 'cmd', this._shellLaunchConfig.args || [], {
				cwd: this._cwd,
				env: { ...process.env, ...this._shellLaunchConfig.env }
			});

			// Example usage of useConpty instead of useConptyDll
			if (this._ptyProcessHelper && this._ptyProcessHelper.useConpty) {
				this.emit('conpty-in-use');
			}

			this._ptyProcess.onData(data => {
				this._onProcessData.fire(data);
			});

			this._ptyProcess.onExit(e => {
				this._pid = e.exitCode || 0;
				this._onProcessExit.fire(e.exitCode);
			});

			// Simulate process ready event
			this._pid = this._ptyProcess.pid || -1;
			this._onProcessReady.fire({
				pid: this._pid,
				cwd: this._cwd,
				windowsPty: {
					backend: 'conpty' as const,
					buildNumber: getWindowsBuildNumber() || 0
				}
			});

			return undefined;
		} catch (error) {
			const launchError: ITerminalLaunchError = {
				message: `Terminal failed to launch: ${error instanceof Error ? error.message : String(error)}`
			};
			return launchError;
		}
	}

	shutdown(immediate: boolean): void {
		if (this._ptyProcess) {
			this._ptyProcess.kill();
			this._ptyProcess = undefined;
		}
	}

	input(data: string): void {
		if (this._ptyProcess) {
			this._ptyProcess.write(data);
		}
	}

	sendSignal(signal: string): void {
		if (this._ptyProcess) {
			this._ptyProcess.kill(signal as any);
		}
	}

	processBinary(data: string): Promise<void> {
		return new Promise((resolve) => {
			if (this._ptyProcess) {
				this._ptyProcess.write(data);
			}
			resolve();
		});
	}

	resize(cols: number, rows: number): void {
		if (this._ptyProcess) {
			this._ptyProcess.resize(cols, rows);
		}
	}

	clearBuffer(): void {
		// Implementation for clearing buffer
	}

	acknowledgeDataEvent(charCount: number): void {
		// Implementation for acknowledging data events
	}

	async setUnicodeVersion(version: '6' | '11'): Promise<void> {
		// Implementation for setting unicode version
	}

	async getInitialCwd(): Promise<string> {
		return this._cwd;
	}

	async getCwd(): Promise<string> {
		return this._cwd;
	}

	async refreshProperty<T extends ProcessPropertyType>(property: T): Promise<IProcessPropertyMap[T]> {
		// Implementation for refreshing properties
		return {} as IProcessPropertyMap[T];
	}

	async updateProperty<T extends ProcessPropertyType>(property: T, value: IProcessPropertyMap[T]): Promise<void> {
		// Implementation for updating properties
	}

	// Additional methods needed by ptyService
	getWindowsPty(): any {
		return this._ptyProcess;
	}

	get shellType(): string {
		return this._shellType;
	}

	// Additional methods needed by ptyService
	clearUnacknowledgedChars(): void {
		// Implementation for clearing unacknowledged characters
	}

	// Legacy methods for compatibility
	kill(): void {
		this.shutdown(true);
	}

	write(data: string): void {
		this.input(data);
	}
}

// Utility check
export function shouldUseConpty(): boolean {
	// Windows 10 build 18309 and above has conpty support
	const buildNumber = getWindowsBuildNumber();
	return buildNumber !== undefined && buildNumber >= 18309;
}


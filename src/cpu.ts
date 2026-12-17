export interface Flags {
	zero: boolean;
	subtraction: boolean;
	halfCarry: boolean;
	carry: boolean;
}

export type Instruction = { mnemonic: string; length: number; duration: number; prefixed: boolean; execute(): void };

const RegisterMap = {
	r8: ["b", "c", "d", "e", "h", "l", "[hl]", "a"] as const,
	r16: ["bc", "de", "hl", "sp"] as const,
	r16stk: ["bc", "de", "hl", "af"] as const,
	r16mem: ["bc", "de", "hl+", "hl-"] as const,
	cond: ["nz", "z", "nc", "c"] as const,
};

export class CPU {
	private instructions: Instruction[] = [];
	public a = 0x00;
	public f = 0x00;
	public b = 0x00;
	public c = 0x00;
	public d = 0x00;
	public e = 0x00;
	public h = 0x00;
	public l = 0x00;
	public sp = 0x00;
	public pc = 0x00;

	public get af(): number {
		return (this.a << 8) | this.f;
	}
	public set af(value: number) {
		this.a = (value >> 8) & 0xff;
		this.f = value & 0xff;
	}

	public get bc(): number {
		return (this.b << 8) | this.c;
	}
	public set bc(value: number) {
		this.b = (value >> 8) & 0xff;
		this.c = value & 0xff;
	}

	public get de(): number {
		return (this.d << 8) | this.e;
	}
	public set de(value: number) {
		this.d = (value >> 8) & 0xff;
		this.e = value & 0xff;
	}

	public get hl(): number {
		return (this.h << 8) | this.l;
	}
	public set hl(value: number) {
		this.h = (value >> 8) & 0xff;
		this.l = value & 0xff;
	}

	public getFlags(): Flags {
		return {
			zero: (this.f & 0x80) !== 0,
			subtraction: (this.f & 0x40) !== 0,
			halfCarry: (this.f & 0x20) !== 0,
			carry: (this.f & 0x10) !== 0,
		};
	}

	public setFlags(flags: Partial<Flags>): void {
		if (flags.zero !== undefined) this.f = flags.zero ? this.f | 0x80 : this.f & ~0x80;

		if (flags.subtraction !== undefined) this.f = flags.subtraction ? this.f | 0x40 : this.f & ~0x40;

		if (flags.halfCarry !== undefined) this.f = flags.halfCarry ? this.f | 0x20 : this.f & ~0x20;

		if (flags.carry !== undefined) this.f = flags.carry ? this.f | 0x10 : this.f & ~0x10;
	}

	private decodeInstruction(opcode: number, isPrefixed: boolean): Instruction {
		const x = opcode >> 6; // opcode bits 7-6
		const y = (opcode >> 3) & 0b111; // opcode bits 5-3
		const z = opcode & 0b111; // opcode bits 2-0

		switch (x) {
			case 0:
				return this.decodeInstructionBlock0(y, z);
			case 1:
				return this.decodeInstructionBlock1(y, z);
			case 2:
				return this.decodeInstructionBlock2(y, z);
			case 3:
				return this.decodeInstructionBlock3(y, z);
			default:
				throw new Error("Could not identifity instruction block");
		}
	}

	private decodeInstructionBlock0(y: number, z: number): Instruction {
		const p = y >> 1; // opcode bits 5-4
		const q = y & 0b1; // opcode bit 3
		const cc = y & 0b11; // opcode bits 4-3

		switch (z) {
			case 0b000:
				switch (y) {
					case 0b000:
						return this.nop();
					case 0b001:
						return this.ldImm16Sp();
					case 0b010:
						return this.stop();
					case 0b011:
						return this.jrImm8();
					default:
						return this.jrCondImm8(cc);
				}
			case 0b001:
				return q === 1 ? this.addHlR16(p) : this.ldR16Imm16(p);
			case 0b010:
				return q === 1 ? this.ldAR16Mem(p) : this.ldR16MemA(p);
			case 0b011:
				return q === 1 ? this.decR16(p) : this.incR16(p);
			case 0b100:
				return this.incR8(y);
			case 0b101:
				return this.decR8(y);
			case 0b110:
				return this.ldR8Imm8(y);
			case 0b111:
				switch (y) {
					case 0b000:
						return this.rlca();
					case 0b001:
						return this.rrca();
					case 0b010:
						return this.rla();
					case 0b011:
						return this.rra();
					case 0b100:
						return this.daa();
					case 0b101:
						return this.cpl();
					case 0b110:
						return this.scf();
					case 0b111:
						return this.ccf();
				}
		}

		throw new Error("Invalid block 0 instruction");
	}

	private decodeInstructionBlock1(y: number, z: number): Instruction {
		if (y === 0b110 && z === 0b110) return this.halt();

		return this.ldR8R8(y, z);
	}

	private decodeInstructionBlock2(y: number, z: number): Instruction {
		switch (y) {
			case 0b000:
				return this.addAR8(z);
			case 0b001:
				return this.adcAR8(z);
			case 0b010:
				return this.subAR8(z);
			case 0b011:
				return this.sbcAR8(z);
			case 0b100:
				return this.andAR8(z);
			case 0b101:
				return this.xorAR8(z);
			case 0b110:
				return this.orAR8(z);
			case 0b111:
				return this.cpAR8(z);
		}

		throw new Error("Invalid block 2 instruction");
	}
}

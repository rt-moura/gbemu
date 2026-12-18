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

	private decodeInstruction(opcode: number): Instruction {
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

	private decodePrefixedInstruction(opcode: number) {
		const x = opcode >> 6; // opcode bits 7-6
		const y = (opcode >> 3) & 0b111; // opcode bits 5-3
		const z = opcode & 0b111; // opcode bits 2-0

		switch (x) {
			case 0b00:
				switch (y) {
					case 0b000:
						return this.rlcR8(z);
					case 0b001:
						return this.rrcR8(z);
					case 0b010:
						return this.rlR8(z);
					case 0b011:
						return this.rrR8(z);
					case 0b100:
						return this.slaR8(z);
					case 0b101:
						return this.sraR8(z);
					case 0b110:
						return this.swapR8(z);
					case 0b111:
						return this.srlR8(z);
				}
				break;
			case 0b01:
				return this.bitB3R8(y, z);
			case 0b10:
				return this.resB3R8(y, z);
			case 0b11:
				return this.setB3R8(y, z);
		}

		throw new Error("Invalid prefixed instruction");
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
				break;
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
				break;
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

	private decodeInstructionBlock3(y: number, z: number): Instruction {
		const p = y >> 1; // opcode bits 5-4
		const q = y & 0b1; // opcode bit 3
		const cc = y & 0b11; // opcode bits 4-3

		switch (z) {
			case 0b000:
				switch (y) {
					case 0b100:
						return this.ldhImm8A();
					case 0b101:
						return this.addSpImm8();
					case 0b110:
						return this.ldhAImm8();
					case 0b111:
						return this.ldHlSp_Imm8();
					default:
						return this.retCond(cc);
				}
				break;
			case 0b001:
				switch (y) {
					case 0b001:
						return this.ret();
					case 0b011:
						return this.reti();
					case 0b101:
						return this.jpHl();
					case 0b111:
						return this.ldSpHl();
					default:
						return this.popR16Stk(p);
				}
				break;
			case 0b010:
				switch (y) {
					case 0b100:
						return this.ldhCA();
					case 0b101:
						return this.ldImm16A();
					case 0b110:
						return this.ldhAC();
					case 0b111:
						return this.ldAImm16();
					default:
						return this.jpCondImm16(cc);
				}
				break;
			case 0b011:
				switch (y) {
					case 0b000:
						return this.jpImm16();
					case 0b001:
						throw new Error("Unexpected CB prefix");
					case 0b110:
						return this.di();
					case 0b111:
						return this.ei();
				}
				break;
			case 0b100:
				if ((y & 0b100) === 0) return this.callCondImm16(cc);
				break;
			case 0b101:
				if (q === 1 && p === 0) return this.callImm16();
				if (q === 0) return this.pushR16Stk(p);
				break;
			case 0b110:
				switch (y) {
					case 0b000:
						return this.addAImm8();
					case 0b001:
						return this.adcAImm8();
					case 0b010:
						return this.subAImm8();
					case 0b011:
						return this.sbcAImm8();
					case 0b100:
						return this.andAImm8();
					case 0b101:
						return this.xorAImm8();
					case 0b110:
						return this.orAImm8();
					case 0b111:
						return this.cpAImm8();
				}
				break;
			case 0b111:
				return this.rstTgt3(y);
		}

		throw new Error("Invalid block 3 instruction");
	}
}

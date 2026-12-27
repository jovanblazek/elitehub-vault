import { writeFileSync } from 'node:fs'
import { renderContract } from './renderContract.js'

writeFileSync(new URL('../src/contract.rs', import.meta.url), renderContract())

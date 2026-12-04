import { defineEventHandler } from 'nitro/h3'
import { handle } from '../../../api.js'
export default defineEventHandler(event => handle(event.req))

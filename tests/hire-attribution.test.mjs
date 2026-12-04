import test from 'node:test'
import assert from 'node:assert/strict'
import { readHireAttribution } from '../src/data/hireAttribution.js'

test('Uses the tagged Hire landing page, persists per tab and ignores unsafe values', () => {
 const storage = { value: null, setItem(key, value) { this.value = value }, getItem() { return this.value }, removeItem() { this.value = null } }
 const landing = new URL('https://www.qingthecreator.xyz/hire/video-editing?utm_source=Instagram&utm_medium=paid_social&utm_campaign=editing_us')
 const later = new URL('https://www.qingthecreator.xyz/hire/video-packages#hire-enquiry')
 assert.deepEqual(readHireAttribution(landing, storage), {source:'instagram', medium:'paid_social', campaign:'editing_us', content:'', path:'/hire/video-editing'})
 assert.equal(readHireAttribution(later, storage).path, '/hire/video-editing')
 assert.equal(readHireAttribution(new URL(landing.href.replace('editing_us','no%0Alabel')), storage), null)
 assert.equal(readHireAttribution(later, storage), null)
})

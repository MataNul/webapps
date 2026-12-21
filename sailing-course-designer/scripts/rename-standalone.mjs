// Gives the single-file build a descriptive name.
import { renameSync } from 'node:fs'
renameSync('standalone/index.html', 'standalone/sailing-course-designer.html')

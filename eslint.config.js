import js from '@eslint/js'
import ts from 'typescript-eslint'
export default [...ts.configs.recommended,js.configs.recommended,{files:['**/*.ts','**/*.tsx'],rules:{'no-undef':'off','no-unused-vars':'off','no-control-regex':'off'}}]

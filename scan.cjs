const result=require('node:child_process').spawnSync('git',['grep','--cached','-IlE','sb_(secret|publishable)_[[:alnum:]_-]+|gh[pousr]_[[:alnum:]]{20,}|BEGIN [A-Z ]*PRIVATE KEY|eyJ[[:alnum:]_-]{25,}[.]|re_[[:alnum:]_-]{25,}','--','.'],{encoding:'utf8'})
if(result.status!==1){console.error('Credential scan failed',result.stdout,result.stderr,result.error);process.exit(1)}


from setuptools import setup, find_packages

setup(
    name="cronitorx",
    version="0.1.0",
    packages=find_packages(),
    install_requires=[
        "aiohttp","psutil"
    ],
    entry_points={
        'console_scripts': [
            'cronitorx=cronitorx.cli:main',
        ],
    },
    author="Your",
    description="CLI tool to discover and monitor cron jobs via custom backend",
    include_package_data=True,
    zip_safe=False,
)
